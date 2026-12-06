import hashlib
import json
import struct
import sys
import zlib
from pathlib import Path

PINNED_SHA1 = "991eeed0106c972e325f1da3c90b2760769712ff"
DATA = Path(__file__).resolve().parents[1] / "src/data"
BANKS = {109: 0, 112: 30001, 110: 40001, 111: 60001}
SPECIAL = {0x246D: "♂", 0x246E: "♀", 0x2486: "PK", 0x2487: "MN"}
ICON_PALETTES = 0x0209054C
HACK_RAM, HACK_IN_ARM9 = 0x021FD080, 0x9ABC0
HACK_FORM_ICONS, HACK_FORM_ICON_ROWS = 0x02204E7C, 307
HACK_SPECIES_ICONS = 0x02206306
FIRST_NEW_SPECIES, LAST_NEW_SPECIES, FIRST_NEW_ICON = 710, 1085, 751
FIRST_FORM_ICON, EGG_ICON, MANAPHY = 685, 683, 490
SHEET_COLUMNS = 16


def files(rom):
    fnt_offset, fnt_size, fat_offset, fat_size = struct.unpack_from("<IIII", rom, 0x40)
    fnt = rom[fnt_offset:fnt_offset + fnt_size]
    fat = [struct.unpack_from("<II", rom, fat_offset + i * 8) for i in range(fat_size // 8)]
    paths = {}

    def walk(directory, prefix):
        offset, file_id, _ = struct.unpack_from("<IHH", fnt, (directory & 0xFFF) * 8)
        while (length := fnt[offset]) != 0:
            name = fnt[offset + 1:offset + 1 + (length & 0x7F)].decode("ascii")
            offset += 1 + (length & 0x7F)
            if length & 0x80:
                walk(struct.unpack_from("<H", fnt, offset)[0], f"{prefix}{name}/")
                offset += 2
            else:
                paths[prefix + name] = file_id
                file_id += 1

    walk(0xF000, "")
    return lambda path: rom[fat[paths[path]][0]:fat[paths[path]][1]]


def narc(data):
    offset, entries, image = struct.unpack_from("<H", data, 0xC)[0], [], 0
    for _ in range(3):
        magic, size = data[offset:offset + 4], struct.unpack_from("<I", data, offset + 4)[0]
        if magic == b"BTAF":
            count = struct.unpack_from("<H", data, offset + 8)[0]
            entries = [struct.unpack_from("<II", data, offset + 12 + i * 8) for i in range(count)]
        elif magic == b"GMIF":
            image = offset + 8
        offset += size
    return [data[image + a:image + b] for a, b in entries]


def text_bank(data):
    lines, section = struct.unpack_from("<H", data, 2)[0], struct.unpack_from("<I", data, 12)[0]
    out = []
    for i in range(lines):
        relative, count = struct.unpack_from("<IH", data, section + 4 + i * 8)
        encrypted = struct.unpack_from(f"<{count}H", data, section + relative)
        key, chars = (encrypted[-1] ^ 0xFFFF) if count else 0, [0] * count
        for j in range(count - 1, -1, -1):
            chars[j] = encrypted[j] ^ key
            key = ((key >> 3) | (key << 13)) & 0xFFFF
        text = []
        for c in chars:
            if c == 0xFFFF:
                break
            text.append(SPECIAL.get(c, chr(c)))
        out.append("".join(text))
    return out


def blz(data):
    word, grow = struct.unpack_from("<II", data, len(data) - 8)
    out = bytearray(data) + bytearray(grow)
    src, dst, end = len(data) - (word >> 24), len(out), len(data) - (word & 0xFFFFFF)
    while src > end:
        src -= 1
        flags = out[src]
        for bit in range(8):
            if src <= end:
                break
            if flags & (0x80 >> bit):
                src -= 2
                pair = out[src + 1] << 8 | out[src]
                for _ in range((pair >> 12) + 3):
                    dst -= 1
                    out[dst] = out[dst + (pair & 0xFFF) + 3]
            else:
                src -= 1
                dst -= 1
                out[dst] = out[src]
    return bytes(out)


def section(data, magic):
    offset = struct.unpack_from("<H", data, 0xC)[0]
    while data[offset:offset + 4] != magic:
        offset += struct.unpack_from("<I", data, offset + 4)[0]
    return offset + 8


def icon_sheet(rom, read, species):
    arm9_offset, _, arm9_ram, arm9_size = struct.unpack_from("<IIII", rom, 0x20)
    arm9 = blz(rom[arm9_offset:arm9_offset + arm9_size])

    def at(address, size):
        start = address - HACK_RAM + HACK_IN_ARM9 if address >= HACK_RAM else address - arm9_ram
        return arm9[start:start + size]

    files, personal = narc(read("a/0/0/7")), narc(read("a/0/1/6"))
    palettes = at(ICON_PALETTES, FIRST_FORM_ICON + 2 + 70)
    hack_forms = {}
    for row in range(HACK_FORM_ICON_ROWS):
        kind, form, _, file, palette, _, _ = struct.unpack("<7H", at(HACK_FORM_ICONS + row * 14, 14))
        hack_forms[kind, form] = (file // 2 - 4, False, palette)

    def icon(kind, form=0, female=False):
        if (kind, form) in hack_forms:
            return hack_forms[kind, form]
        if FIRST_NEW_SPECIES <= kind <= LAST_NEW_SPECIES:
            packed = struct.unpack("<H", at(HACK_SPECIES_ICONS + 2 * (kind - FIRST_NEW_SPECIES), 2))[0]
            return kind - FIRST_NEW_SPECIES + FIRST_NEW_ICON, False, packed >> 14
        info = personal[kind]
        record = palette = kind
        if 0 < form < info[0x20] and not info[0x21] & 0x80:
            first = FIRST_FORM_ICON + struct.unpack_from("<H", info, 0x1E)[0] + form
            record, palette = first - 1, first + 1
        if female:
            return record, bool(files[9 + 2 * record]), palettes[palette] >> 4
        return record, False, palettes[palette] & 15

    def egg(kind):
        manaphy = int(kind == MANAPHY)
        return EGG_ICON + manaphy, False, palettes[FIRST_FORM_ICON + manaphy] & 15

    cells, table = {}, {}
    for key, entry in species.items():
        table[key] = [cells.setdefault(icon(int(key), form), len(cells)) for form in range(max(entry.get("forms", 1), 1))]
        female = icon(int(key), 0, True)
        if female[1]:
            table[key + "f"] = [cells.setdefault(female, len(cells))]
    table["egg"] = [cells.setdefault(egg(kind), len(cells)) for kind in (1, MANAPHY)]

    colours = section(files[0], b"TTLP")
    colours = files[0][colours + struct.unpack_from("<I", files[0], colours + 12)[0]:][:3 * 32]
    colours = [struct.unpack_from("<H", colours, i)[0] for i in range(0, len(colours), 2)]
    colours = [(0, 0, 0)] + [tuple((c >> shift & 31) << 3 | (c >> shift & 31) >> 2 for shift in (0, 5, 10)) for p in range(3) for c in colours[p * 16 + 1:p * 16 + 16]]
    width, rows = SHEET_COLUMNS * 64, -(-len(cells) // SHEET_COLUMNS) * 32
    pixels = [bytearray(width) for _ in range(rows)]
    for (record, female, palette), n in cells.items():
        data = files[8 + 2 * record + female]
        start = section(data, b"RAHC")
        tiles = data[start + struct.unpack_from("<I", data, start + 20)[0]:]
        for i in range(2048):
            frame, tile, y, x = i >> 10, i >> 6 & 15, i >> 3 & 7, i & 7
            value = tiles[(frame * 16 + tile) * 32 + y * 4 + x // 2] >> (x & 1) * 4 & 15
            if value:
                pixels[n // SHEET_COLUMNS * 32 + tile // 4 * 8 + y][n % SHEET_COLUMNS * 64 + frame * 32 + tile % 4 * 8 + x] = palette * 15 + value
    return table, png(pixels, colours)


def png(rows, colours):
    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))

    image = zlib.compress(b"".join(b"\0" + bytes(row) for row in rows), 9)
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", len(rows[0]), len(rows), 8, 3, 0, 0, 0))
            + chunk(b"PLTE", b"".join(bytes(c) for c in colours)) + chunk(b"tRNS", b"\0")
            + chunk(b"IDAT", image) + chunk(b"IEND", b""))


def main():
    rom = Path(sys.argv[1]).read_bytes()
    if hashlib.sha1(rom).hexdigest() != PINNED_SHA1:
        sys.exit(f"romdata.py: not Boundless Black 2 v1.0.9 (SHA-1 {PINNED_SHA1})")
    read = files(rom)
    texts = narc(read("a/0/0/2"))
    names = {}
    for bank, first in BANKS.items():
        for i, name in enumerate(text_bank(texts[bank])):
            if name.strip() and not name.startswith("－") and "" not in name and name != "’s ":
                names[first + i] = name
    write("locations.json", {str(k): v for k, v in sorted(names.items())})
    records = narc(read("a/0/2/1"))
    moves = json.loads((DATA / "moves.json").read_text(encoding="utf-8"))
    for key, move in moves.items():
        record = records[int(key)]
        if record[5] != move["pp"]:
            sys.exit(f"romdata.py: move {key} has {record[5]} PP in the ROM, {move['pp']} in moves.json")
        move["type"] = record[0]
    write("moves.json", moves)
    species = json.loads((DATA / "species.json").read_text(encoding="utf-8"))
    table, sheet = icon_sheet(rom, read, species)
    write("icons.json", table)
    (DATA / "icons.png").write_bytes(sheet)
    print(f"{len(names)} locations, {len(moves)} move types, {sum(map(len, table.values()))} icons")


def write(name, table):
    lines = ",\n".join(f"{json.dumps(k)}:{json.dumps(v, ensure_ascii=False, separators=(',', ':'))}" for k, v in table.items())
    (DATA / name).write_text("{\n" + lines + "\n}\n", encoding="utf-8")


if __name__ == "__main__":
    main()

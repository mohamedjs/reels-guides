#pragma once
#include <cstdint>
#include <cstdio>
#include <string>
#include <vector>

namespace fs {

// Fast binary PPM (P6) writer — zero dependencies, lossless, read directly by ffmpeg
inline bool writePPM(const std::string& path, int w, int h, const std::vector<uint8_t>& rgb) {
    FILE* f = std::fopen(path.c_str(), "wb");
    if (!f) return false;
    std::fprintf(f, "P6\n%d %d\n255\n", w, h);
    size_t expected = size_t(w) * size_t(h) * 3;
    bool ok = (std::fwrite(rgb.data(), 1, expected, f) == expected);
    std::fclose(f);
    return ok;
}

// Minimal self-contained pure-C++ PNG writer (RGB 8-bit, uncompressed DEFLATE stored blocks).
// Valid standard PNG with proper CRC-32 and Adler-32 checksums, zero external libraries.
inline bool writePNG(const std::string& path, int w, int h, const std::vector<uint8_t>& rgb) {
    auto writeBE32 = [](std::vector<uint8_t>& out, uint32_t v) {
        out.push_back(uint8_t((v >> 24) & 0xFF));
        out.push_back(uint8_t((v >> 16) & 0xFF));
        out.push_back(uint8_t((v >> 8) & 0xFF));
        out.push_back(uint8_t(v & 0xFF));
    };

    static uint32_t crcTable[256];
    static bool crcReady = false;
    if (!crcReady) {
        for (uint32_t n = 0; n < 256; ++n) {
            uint32_t c = n;
            for (int k = 0; k < 8; ++k)
                c = (c & 1u) ? (0xEDB88320u ^ (c >> 1)) : (c >> 1);
            crcTable[n] = c;
        }
        crcReady = true;
    }
    auto crc32 = [](const uint8_t* data, size_t len) -> uint32_t {
        uint32_t c = 0xFFFFFFFFu;
        for (size_t i = 0; i < len; ++i)
            c = crcTable[(c ^ data[i]) & 0xFFu] ^ (c >> 8);
        return c ^ 0xFFFFFFFFu;
    };

    auto pushChunk = [&](std::vector<uint8_t>& out, const char tag[4], const std::vector<uint8_t>& payload) {
        writeBE32(out, uint32_t(payload.size()));
        size_t tagStart = out.size();
        out.insert(out.end(), tag, tag + 4);
        out.insert(out.end(), payload.begin(), payload.end());
        uint32_t crc = crc32(out.data() + tagStart, 4 + payload.size());
        writeBE32(out, crc);
    };

    // Build raw filtered scanlines (filter type 0 = None per row)
    const size_t rowBytes = size_t(w) * 3;
    std::vector<uint8_t> raw;
    raw.reserve(size_t(h) * (rowBytes + 1));
    uint32_t adlerA = 1, adlerB = 0;
    for (int y = 0; y < h; ++y) {
        raw.push_back(0);
        adlerA = (adlerA + 0) % 65521u;
        adlerB = (adlerB + adlerA) % 65521u;
        const uint8_t* row = rgb.data() + size_t(y) * rowBytes;
        for (size_t x = 0; x < rowBytes; ++x) {
            uint8_t b = row[x];
            raw.push_back(b);
            adlerA = (adlerA + b) % 65521u;
            adlerB = (adlerB + adlerA) % 65521u;
        }
    }

    // Wrap raw scanlines in zlib + uncompressed DEFLATE stored blocks (max 65535 bytes/block)
    std::vector<uint8_t> zdata;
    zdata.reserve(raw.size() + (raw.size() / 65535 + 2) * 5 + 6);
    zdata.push_back(0x78); // CMF: deflate, 32K window
    zdata.push_back(0x01); // FLG: no dict, check bits (0x7801 % 31 == 0)
    size_t pos = 0;
    while (pos < raw.size()) {
        size_t chunk = std::min<size_t>(65535, raw.size() - pos);
        bool last = (pos + chunk >= raw.size());
        zdata.push_back(last ? 0x01 : 0x00);
        uint16_t len16 = uint16_t(chunk);
        uint16_t nlen16 = uint16_t(~len16);
        zdata.push_back(uint8_t(len16 & 0xFF));
        zdata.push_back(uint8_t(len16 >> 8));
        zdata.push_back(uint8_t(nlen16 & 0xFF));
        zdata.push_back(uint8_t(nlen16 >> 8));
        zdata.insert(zdata.end(), raw.begin() + pos, raw.begin() + pos + chunk);
        pos += chunk;
    }
    uint32_t adler = (adlerB << 16) | adlerA;
    writeBE32(zdata, adler);

    std::vector<uint8_t> png;
    png.reserve(zdata.size() + 128);
    const uint8_t sig[8] = {137, 80, 78, 71, 13, 10, 26, 10};
    png.insert(png.end(), sig, sig + 8);

    std::vector<uint8_t> ihdr;
    writeBE32(ihdr, uint32_t(w));
    writeBE32(ihdr, uint32_t(h));
    ihdr.push_back(8); // bit depth
    ihdr.push_back(2); // color type: Truecolor RGB
    ihdr.push_back(0); // compression
    ihdr.push_back(0); // filter
    ihdr.push_back(0); // interlace
    pushChunk(png, "IHDR", ihdr);
    pushChunk(png, "IDAT", zdata);
    pushChunk(png, "IEND", {});

    FILE* f = std::fopen(path.c_str(), "wb");
    if (!f) return false;
    bool ok = (std::fwrite(png.data(), 1, png.size(), f) == png.size());
    std::fclose(f);
    return ok;
}

} // namespace fs

#pragma once
#include <algorithm>
#include <cmath>
#include <cstdint>

namespace fs {

constexpr float PI = 3.14159265358979323846f;
constexpr float TAU = 2.0f * PI;

inline float clampf(float x, float lo, float hi) {
    return x < lo ? lo : (x > hi ? hi : x);
}
inline float sat(float x) { return clampf(x, 0.0f, 1.0f); }
inline float sq(float x) { return x * x; }
inline float safeSqrt(float x) { return x > 0.0f ? std::sqrt(x) : 0.0f; }
inline float safePow(float a, float b) { return std::pow(std::max(1e-6f, a), b); }

inline float smooth01(float x) {
    x = sat(x);
    return x * x * (3.0f - 2.0f * x);
}
inline float smoothstep(float a, float b, float x) {
    return smooth01((x - a) / (b - a));
}
inline float smootherstep(float a, float b, float x) {
    float t = sat((x - a) / (b - a));
    return t * t * t * (t * (t * 6.0f - 15.0f) + 10.0f);
}
inline float mixf(float a, float b, float t) { return a + (b - a) * t; }
inline float fract(float x) { return x - std::floor(x); }

struct Vec2 {
    float x = 0.0f, y = 0.0f;
    constexpr Vec2() = default;
    constexpr Vec2(float x_, float y_) : x(x_), y(y_) {}
    Vec2 operator+(Vec2 b) const { return {x + b.x, y + b.y}; }
    Vec2 operator-(Vec2 b) const { return {x - b.x, y - b.y}; }
    Vec2 operator*(float s) const { return {x * s, y * s}; }
};

inline float dot(Vec2 a, Vec2 b) { return a.x * b.x + a.y * b.y; }
inline float length(Vec2 a) { return std::sqrt(dot(a, a)); }

struct Vec3 {
    float x = 0.0f, y = 0.0f, z = 0.0f;
    constexpr Vec3() = default;
    constexpr Vec3(float x_, float y_, float z_) : x(x_), y(y_), z(z_) {}
    explicit constexpr Vec3(float v) : x(v), y(v), z(v) {}

    Vec3 operator+(Vec3 b) const { return {x + b.x, y + b.y, z + b.z}; }
    Vec3 operator-(Vec3 b) const { return {x - b.x, y - b.y, z - b.z}; }
    Vec3 operator-() const { return {-x, -y, -z}; }
    Vec3 operator*(float s) const { return {x * s, y * s, z * s}; }
    Vec3 operator*(Vec3 b) const { return {x * b.x, y * b.y, z * b.z}; }
    Vec3 operator/(float s) const { float inv = 1.0f / s; return {x * inv, y * inv, z * inv}; }
    Vec3& operator+=(Vec3 b) { x += b.x; y += b.y; z += b.z; return *this; }
    Vec3& operator-=(Vec3 b) { x -= b.x; y -= b.y; z -= b.z; return *this; }
    Vec3& operator*=(float s) { x *= s; y *= s; z *= s; return *this; }
    Vec3& operator*=(Vec3 b) { x *= b.x; y *= b.y; z *= b.z; return *this; }
};

inline Vec3 operator*(float s, Vec3 v) { return {v.x * s, v.y * s, v.z * s}; }
inline float dot(Vec3 a, Vec3 b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
inline float len2(Vec3 a) { return dot(a, a); }
inline float length(Vec3 a) { return std::sqrt(len2(a)); }
inline Vec3 norm(Vec3 a) {
    float l2 = len2(a);
    return l2 > 1e-18f ? a * (1.0f / std::sqrt(l2)) : Vec3(0.0f, 1.0f, 0.0f);
}
inline Vec3 cross(Vec3 a, Vec3 b) {
    return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x};
}
inline Vec3 mixv(Vec3 a, Vec3 b, float t) { return a + (b - a) * t; }
inline Vec3 minv(Vec3 a, Vec3 b) { return {std::min(a.x, b.x), std::min(a.y, b.y), std::min(a.z, b.z)}; }
inline Vec3 maxv(Vec3 a, Vec3 b) { return {std::max(a.x, b.x), std::max(a.y, b.y), std::max(a.z, b.z)}; }
inline Vec3 absv(Vec3 a) { return {std::fabs(a.x), std::fabs(a.y), std::fabs(a.z)}; }
inline Vec3 clampv(Vec3 v, float lo, float hi) {
    return {clampf(v.x, lo, hi), clampf(v.y, lo, hi), clampf(v.z, lo, hi)};
}
inline Vec3 reflect(Vec3 i, Vec3 n) { return i - n * (2.0f * dot(n, i)); }
inline Vec3 rotX(Vec3 p, float a) {
    float c = std::cos(a), s = std::sin(a);
    return {p.x, p.y * c - p.z * s, p.y * s + p.z * c};
}
inline Vec3 rotY(Vec3 p, float a) {
    float c = std::cos(a), s = std::sin(a);
    return {p.x * c + p.z * s, p.y, -p.x * s + p.z * c};
}
inline Vec3 rotZ(Vec3 p, float a) {
    float c = std::cos(a), s = std::sin(a);
    return {p.x * c - p.y * s, p.x * s + p.y * c, p.z};
}
inline bool isFiniteV(Vec3 v) {
    return std::isfinite(v.x) && std::isfinite(v.y) && std::isfinite(v.z);
}

// Deterministic hashes & procedural noise
inline uint32_t hashU32(uint32_t x) {
    x ^= x >> 16;
    x *= 0x7feb352du;
    x ^= x >> 15;
    x *= 0x846ca68bu;
    x ^= x >> 16;
    return x;
}
inline float hashF(uint32_t x) {
    return float(hashU32(x) >> 8) * (1.0f / 16777216.0f);
}
inline float hash2(int x, int y) {
    return hashF(uint32_t(x) * 374761393u + uint32_t(y) * 668265263u + 1442695041u);
}
inline float hash3(int x, int y, int z) {
    return hashF(uint32_t(x) * 374761393u + uint32_t(y) * 668265263u + uint32_t(z) * 2246822519u + 3266489917u);
}

inline float noise2(float x, float y) {
    int ix = int(std::floor(x));
    int iy = int(std::floor(y));
    float fx = x - ix;
    float fy = y - iy;
    float ux = fx * fx * (3.0f - 2.0f * fx);
    float uy = fy * fy * (3.0f - 2.0f * fy);
    float a = hash2(ix, iy);
    float b = hash2(ix + 1, iy);
    float c = hash2(ix, iy + 1);
    float d = hash2(ix + 1, iy + 1);
    return mixf(mixf(a, b, ux), mixf(c, d, ux), uy);
}

inline float noise3(Vec3 p) {
    int ix = int(std::floor(p.x));
    int iy = int(std::floor(p.y));
    int iz = int(std::floor(p.z));
    float fx = p.x - ix;
    float fy = p.y - iy;
    float fz = p.z - iz;
    float ux = fx * fx * (3.0f - 2.0f * fx);
    float uy = fy * fy * (3.0f - 2.0f * fy);
    float uz = fz * fz * (3.0f - 2.0f * fz);
    float n000 = hash3(ix, iy, iz);
    float n100 = hash3(ix + 1, iy, iz);
    float n010 = hash3(ix, iy + 1, iz);
    float n110 = hash3(ix + 1, iy + 1, iz);
    float n001 = hash3(ix, iy, iz + 1);
    float n101 = hash3(ix + 1, iy, iz + 1);
    float n011 = hash3(ix, iy + 1, iz + 1);
    float n111 = hash3(ix + 1, iy + 1, iz + 1);
    float nx00 = mixf(n000, n100, ux);
    float nx10 = mixf(n010, n110, ux);
    float nx01 = mixf(n001, n101, ux);
    float nx11 = mixf(n011, n111, ux);
    return mixf(mixf(nx00, nx10, uy), mixf(nx01, nx11, uy), uz);
}

inline float fbm2(float x, float y, int oct = 4) {
    float val = 0.0f;
    float amp = 0.5f;
    for (int i = 0; i < oct; ++i) {
        val += amp * noise2(x, y);
        float nx = x * 1.62f + y * 1.21f + 13.7f;
        float ny = -x * 1.21f + y * 1.62f + 29.3f;
        x = nx; y = ny;
        amp *= 0.5f;
    }
    return val;
}

inline float fbm3(Vec3 p, int oct = 3) {
    float val = 0.0f;
    float amp = 0.5f;
    for (int i = 0; i < oct; ++i) {
        val += amp * noise3(p);
        p = Vec3(p.x * 1.97f + p.z * 0.35f + 17.1f,
                 p.y * 2.01f - p.x * 0.25f + 31.4f,
                 p.z * 1.95f + p.y * 0.31f + 47.2f);
        amp *= 0.5f;
    }
    return val;
}

// ACES Filmic Tone Mapping (Narkowicz fit)
inline Vec3 acesTonemap(Vec3 x) {
    constexpr float a = 2.51f;
    constexpr float b = 0.03f;
    constexpr float c = 2.43f;
    constexpr float d = 0.59f;
    constexpr float e = 0.14f;
    auto tm = [](float v) {
        v = std::max(0.0f, v);
        return sat((v * (a * v + b)) / (v * (c * v + d) + e));
    };
    return {tm(x.x), tm(x.y), tm(x.z)};
}

inline float linearToSrgb(float c) {
    c = sat(c);
    return c <= 0.0031308f ? 12.92f * c : 1.055f * std::pow(c, 1.0f / 2.4f) - 0.055f;
}

inline Vec3 linearToSrgb(Vec3 c) {
    return {linearToSrgb(c.x), linearToSrgb(c.y), linearToSrgb(c.z)};
}

} // namespace fs

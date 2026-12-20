#pragma once
#include "math.hpp"

namespace fs {

// Smooth polynomial minimum (IQ)
inline float smin(float a, float b, float k) {
    if (k <= 1e-6f) return std::min(a, b);
    float h = std::max(k - std::fabs(a - b), 0.0f) / k;
    return std::min(a, b) - h * h * k * 0.25f;
}

inline float smax(float a, float b, float k) {
    return -smin(-a, -b, k);
}

// Smooth min returning blend factor h in [0,1] (0 => a, 1 => b)
inline float sminBlend(float a, float b, float k, float& hOut) {
    if (k <= 1e-6f) {
        hOut = (b < a) ? 1.0f : 0.0f;
        return std::min(a, b);
    }
    float h = sat(0.5f + 0.5f * (b - a) / k);
    hOut = 1.0f - h;
    return mixf(b, a, h) - k * h * (1.0f - h);
}

inline float sdSphere(Vec3 p, Vec3 c, float r) {
    return length(p - c) - r;
}

inline float sdEllipsoid(Vec3 p, Vec3 r) {
    Vec3 q{p.x / r.x, p.y / r.y, p.z / r.z};
    float k0 = length(q);
    if (k0 < 1e-6f) return -std::min({r.x, r.y, r.z});
    Vec3 q2{p.x / (r.x * r.x), p.y / (r.y * r.y), p.z / (r.z * r.z)};
    float k1 = length(q2);
    return k0 * (k0 - 1.0f) / k1;
}

inline float sdCapsule(Vec3 p, Vec3 a, Vec3 b, float r) {
    Vec3 pa = p - a, ba = b - a;
    float denom = dot(ba, ba);
    float h = denom > 1e-8f ? sat(dot(pa, ba) / denom) : 0.0f;
    return length(pa - ba * h) - r;
}

// Tapered capsule (smooth round cone, IQ exact)
inline float sdRoundCone(Vec3 p, Vec3 a, Vec3 b, float r1, float r2) {
    Vec3 ba = b - a;
    float l2 = dot(ba, ba);
    if (l2 < 1e-8f) return length(p - a) - std::max(r1, r2);
    float rr = r1 - r2;
    float a2 = l2 - rr * rr;
    float il2 = 1.0f / l2;
    Vec3 pa = p - a;
    float y = dot(pa, ba);
    float z = y - l2;
    Vec3 x = pa * l2 - ba * y;
    float x2 = dot(x, x);
    float y2 = y * y * l2;
    float z2 = z * z * l2;
    float k = (rr >= 0.0f ? 1.0f : -1.0f) * rr * rr * x2;
    if ((z >= 0.0f ? 1.0f : -1.0f) * a2 * z2 > k)
        return safeSqrt(x2 + z2) * il2 - r2;
    if ((y >= 0.0f ? 1.0f : -1.0f) * a2 * y2 < k)
        return safeSqrt(x2 + y2) * il2 - r1;
    return (safeSqrt(x2 * a2 * il2) + y * rr) * il2 - r1;
}

inline float sdRoundBox(Vec3 p, Vec3 b, float r) {
    Vec3 q = absv(p) - b;
    Vec3 m = maxv(q, Vec3(0.0f));
    return length(m) + std::min(std::max(q.x, std::max(q.y, q.z)), 0.0f) - r;
}

struct BBox {
    Vec3 bmin{1e9f, 1e9f, 1e9f};
    Vec3 bmax{-1e9f, -1e9f, -1e9f};

    void expand(Vec3 p, float pad = 0.0f) {
        bmin = minv(bmin, p - Vec3(pad));
        bmax = maxv(bmax, p + Vec3(pad));
    }

    float distToPoint(Vec3 p) const {
        Vec3 c = (bmin + bmax) * 0.5f;
        Vec3 h = (bmax - bmin) * 0.5f;
        Vec3 q = absv(p - c) - h;
        Vec3 m = maxv(q, Vec3(0.0f));
        return length(m) + std::min(std::max(q.x, std::max(q.y, q.z)), 0.0f);
    }

    bool intersectRay(Vec3 ro, Vec3 invRd, float tMax, float& tEnter, float& tExit) const {
        float tx1 = (bmin.x - ro.x) * invRd.x;
        float tx2 = (bmax.x - ro.x) * invRd.x;
        float tmin = std::min(tx1, tx2);
        float tmax = std::max(tx1, tx2);

        float ty1 = (bmin.y - ro.y) * invRd.y;
        float ty2 = (bmax.y - ro.y) * invRd.y;
        tmin = std::max(tmin, std::min(ty1, ty2));
        tmax = std::min(tmax, std::max(ty1, ty2));

        float tz1 = (bmin.z - ro.z) * invRd.z;
        float tz2 = (bmax.z - ro.z) * invRd.z;
        tmin = std::max(tmin, std::min(tz1, tz2));
        tmax = std::min(tmax, std::max(tz1, tz2));

        tEnter = std::max(0.0f, tmin);
        tExit = std::min(tMax, tmax);
        return tExit >= tEnter;
    }
};

struct BSphere {
    Vec3 c{0.0f, 0.0f, 0.0f};
    float r = 0.0f;

    float distToPoint(Vec3 p) const { return length(p - c) - r; }

    bool intersectRay(Vec3 ro, Vec3 rd, float tMax) const {
        Vec3 oc = ro - c;
        float b = dot(oc, rd);
        float c2 = dot(oc, oc) - r * r;
        if (c2 <= 0.0f) return true;
        if (b > 0.0f) return false;
        float disc = b * b - c2;
        if (disc < 0.0f) return false;
        float t = -b - std::sqrt(disc);
        return t <= tMax;
    }
};

} // namespace fs

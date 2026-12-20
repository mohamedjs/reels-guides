#pragma once
#include "math.hpp"
#include "scene.hpp"
#include <atomic>
#include <vector>

#ifdef _OPENMP
#include <omp.h>
#endif

namespace fs {

inline Vec3 calcNormal(Vec3 p, const FrameState& st, const RayMask& mask, float eps = 0.0020f) {
    const Vec3 k1( 1.0f, -1.0f, -1.0f);
    const Vec3 k2(-1.0f, -1.0f,  1.0f);
    const Vec3 k3(-1.0f,  1.0f, -1.0f);
    const Vec3 k4( 1.0f,  1.0f,  1.0f);
    Vec3 n = k1 * mapScene(p + k1 * eps, st, mask).d
           + k2 * mapScene(p + k2 * eps, st, mask).d
           + k3 * mapScene(p + k3 * eps, st, mask).d
           + k4 * mapScene(p + k4 * eps, st, mask).d;
    return norm(n);
}

inline float calcAO(Vec3 p, Vec3 n, const FrameState& st) {
    // Only test subsystems within AO radius (~0.9m)
    bool checkFam  = (st.familyBox.distToPoint(p) < 0.95f);
    bool checkTree = (st.treeBox.distToPoint(p) < 0.95f);
    bool checkTerr = (p.y < 1.3f && p.z > -6.5f);
    float occ = 0.0f;
    float weight = 1.0f;
    for (int i = 1; i <= 5; ++i) {
        float h = 0.032f + 0.13f * float(i) * float(i) * 0.25f;
        float d = mapShadow(p + n * h, st, checkFam, checkTree, checkTerr);
        occ += (h - d) * weight;
        weight *= 0.68f;
    }
    return sat(1.0f - 1.55f * occ);
}

// Fast, mathematically exact ray-AABB-culled monotonic soft shadow raymarcher
inline float softShadow(Vec3 ro, Vec3 rd, float mint, float maxt, float k, const FrameState& st) {
    float t0, t1;
    // Pad bounding boxes slightly for soft penumbra radius (~0.35m)
    BBox famPad{st.familyBox.bmin - Vec3(0.35f), st.familyBox.bmax + Vec3(0.35f)};
    BBox treePad{st.treeBox.bmin - Vec3(0.45f), st.treeBox.bmax + Vec3(0.45f)};
    bool checkFam  = famPad.intersectRay(ro, st.invSunDir, maxt, t0, t1);
    bool checkTree = treePad.intersectRay(ro, st.invSunDir, maxt, t0, t1);
    // The gentle bluff top never self-shadows at sunDir.y=0.112; cliff only self-shadows below y < -0.15
    bool checkTerr = (ro.y < -0.12f);

    if (!checkFam && !checkTree && !checkTerr) return 1.0f;

    float res = 1.0f;
    float t = mint;
    for (int i = 0; i < 44; ++i) {
        Vec3 p = ro + rd * t;
        if (p.z < -6.4f && rd.z <= 0.0f) break;
        if (p.y > 5.2f && rd.y >= 0.0f) break;
        float h = mapShadow(p, st, checkFam, checkTree, checkTerr);
        if (h < 0.0008f) return 0.0f;
        res = std::min(res, k * h / t);
        t += clampf(h * 0.90f, 0.015f, 0.45f);
        if (t > maxt) break;
    }
    return smooth01(res);
}

inline void materialProps(int mat, Vec3 p, float aux, Vec3& albedo, float& roughness, float& sss, float& bumpAmt) {
    roughness = 0.78f;
    sss = 0.0f;
    bumpAmt = 0.032f;

    switch (mat) {
        case MAT_GRASS: {
            float n1 = fbm2(p.x * 1.25f + 2.1f, p.z * 1.25f - 1.3f, 3);
            float n2 = noise2(p.x * 5.8f, p.z * 5.8f);
            Vec3 darkGrass(0.095f, 0.180f, 0.075f);
            Vec3 midGrass (0.215f, 0.300f, 0.105f);
            Vec3 dryGold  (0.460f, 0.365f, 0.135f);
            Vec3 dirtPath (0.355f, 0.245f, 0.148f);
            albedo = mixv(darkGrass, midGrass, smoothstep(0.22f, 0.76f, n1));
            albedo = mixv(albedo, dryGold, smoothstep(0.54f, 0.92f, n1 * 0.56f + n2 * 0.44f) * 0.65f);
            if (aux >= 0.0f) {
                float pathDist = length(Vec2((p.x - 0.30f) * 0.62f, (p.z - 0.12f) * 1.25f));
                float pathMask = 1.0f - smoothstep(0.45f, 1.35f, pathDist);
                albedo = mixv(albedo, dirtPath, pathMask * 0.36f);
                albedo = mixv(albedo, dirtPath * 0.92f, smoothstep(0.06f, 0.45f, aux) * 0.55f);
            } else {
                albedo = mixv(midGrass * 1.18f, dryGold * 1.25f, 0.55f);
            }
            roughness = 0.88f;
            sss = (aux < 0.0f) ? 0.58f : 0.22f;
            bumpAmt = 0.068f;
            break;
        }
        case MAT_CLIFF: {
            float strata = 0.5f + 0.5f * std::sin(p.y * 5.8f + fbm2(p.x * 1.2f, p.z * 1.2f, 3) * 3.2f);
            Vec3 rockDark(0.18f, 0.115f, 0.090f);
            Vec3 rockWarm(0.40f, 0.240f, 0.152f);
            Vec3 rockSand(0.54f, 0.365f, 0.225f);
            albedo = mixv(rockDark, rockWarm, smoothstep(0.2f, 0.7f, strata));
            albedo = mixv(albedo, rockSand, smoothstep(0.65f, 0.95f, strata) * 0.50f);
            float wet = 1.0f - smoothstep(SEA_Y + 0.05f, SEA_Y + 0.65f, p.y);
            albedo *= mixf(1.0f, 0.46f, wet);
            roughness = mixf(0.86f, 0.32f, wet);
            bumpAmt = 0.10f;
            break;
        }
        case MAT_PEBBLE: {
            float n = noise3(p * 7.5f);
            albedo = mixv(Vec3(0.36f, 0.31f, 0.25f), Vec3(0.52f, 0.43f, 0.34f), n);
            roughness = 0.76f;
            bumpAmt = 0.045f;
            break;
        }
        case MAT_BARK: {
            float grain = fbm3(Vec3(p.x * 5.5f, p.y * 2.4f, p.z * 5.5f), 3);
            Vec3 darkBark(0.12f, 0.080f, 0.060f);
            Vec3 warmBark(0.26f, 0.180f, 0.122f);
            albedo = mixv(darkBark, warmBark, smoothstep(0.24f, 0.78f, grain));
            roughness = 0.88f;
            bumpAmt = 0.090f;
            break;
        }
        case MAT_LEAVES: {
            float vCoarse = fbm3(p * 4.2f, 3);
            float vFine   = noise3(p * 20.0f);
            Vec3 deepOlive(0.060f, 0.145f, 0.080f);
            Vec3 warmSage (0.170f, 0.275f, 0.098f);
            Vec3 goldLeaf (0.520f, 0.415f, 0.115f);
            float t = sat(aux * 0.60f + vCoarse * 0.48f + (vFine - 0.5f) * 0.28f - 0.10f);
            albedo = mixv(deepOlive, warmSage, smoothstep(0.14f, 0.64f, t));
            albedo = mixv(albedo, goldLeaf, smoothstep(0.58f, 0.96f, t) * 0.82f);
            roughness = 0.72f;
            sss = 0.88f;
            bumpAmt = 0.24f;
            break;
        }
        case MAT_SKIN: {
            albedo = Vec3(0.62f, 0.42f, 0.31f);
            roughness = 0.62f;
            sss = 0.28f;
            bumpAmt = 0.016f;
            break;
        }
        case MAT_DAD_JACKET: {
            float weave = noise3(p * 26.0f);
            albedo = mixv(Vec3(0.11f, 0.17f, 0.25f), Vec3(0.16f, 0.23f, 0.33f), weave);
            roughness = 0.82f;
            bumpAmt = 0.042f;
            break;
        }
        case MAT_DAD_PANTS: {
            float weave = noise3(p * 22.0f);
            albedo = mixv(Vec3(0.20f, 0.155f, 0.125f), Vec3(0.27f, 0.215f, 0.175f), weave);
            roughness = 0.84f;
            bumpAmt = 0.036f;
            break;
        }
        case MAT_DAD_HAIR: {
            float strand = noise3(Vec3(p.x * 35.0f, p.y * 18.0f, p.z * 35.0f));
            albedo = mixv(Vec3(0.10f, 0.062f, 0.044f), Vec3(0.175f, 0.112f, 0.076f), strand);
            roughness = 0.56f;
            bumpAmt = 0.050f;
            break;
        }
        case MAT_MOM_DRESS: {
            float weave = noise3(p * 24.0f);
            albedo = mixv(Vec3(0.54f, 0.20f, 0.15f), Vec3(0.66f, 0.28f, 0.20f), sat(weave * 0.7f + aux * 0.25f + 0.15f));
            roughness = 0.78f;
            sss = 0.20f;
            bumpAmt = 0.035f;
            break;
        }
        case MAT_MOM_SHAWL: {
            float knit = noise3(p * 30.0f);
            albedo = mixv(Vec3(0.66f, 0.54f, 0.40f), Vec3(0.76f, 0.64f, 0.50f), knit);
            roughness = 0.84f;
            sss = 0.15f;
            bumpAmt = 0.040f;
            break;
        }
        case MAT_MOM_HAIR: {
            float strand = noise3(Vec3(p.x * 40.0f, p.y * 14.0f, p.z * 40.0f));
            albedo = mixv(Vec3(0.075f, 0.046f, 0.036f), Vec3(0.145f, 0.088f, 0.062f), strand);
            roughness = 0.48f;
            bumpAmt = 0.052f;
            break;
        }
        case MAT_BOY_SWEATER: {
            float knit = noise3(p * 28.0f);
            albedo = mixv(Vec3(0.68f, 0.48f, 0.21f), Vec3(0.80f, 0.60f, 0.30f), knit);
            roughness = 0.84f;
            sss = 0.15f;
            bumpAmt = 0.048f;
            break;
        }
        case MAT_BOY_PANTS: {
            float weave = noise3(p * 24.0f);
            albedo = mixv(Vec3(0.13f, 0.24f, 0.29f), Vec3(0.19f, 0.32f, 0.38f), weave);
            roughness = 0.82f;
            bumpAmt = 0.036f;
            break;
        }
        case MAT_BOY_HAIR: {
            float strand = noise3(Vec3(p.x * 32.0f, p.y * 18.0f, p.z * 32.0f));
            albedo = mixv(Vec3(0.145f, 0.088f, 0.056f), Vec3(0.24f, 0.150f, 0.095f), strand);
            roughness = 0.54f;
            bumpAmt = 0.048f;
            break;
        }
        case MAT_SHOES: {
            albedo = Vec3(0.18f, 0.125f, 0.098f);
            roughness = 0.68f;
            bumpAmt = 0.028f;
            break;
        }
        case MAT_FLOWER: {
            albedo = Vec3(0.95f, 0.76f, 0.30f);
            roughness = 0.65f;
            sss = 0.48f;
            bumpAmt = 0.02f;
            break;
        }
        default:
            albedo = Vec3(0.5f);
            break;
    }
}

inline Vec3 shadeOcean(Vec3 ro, Vec3 rd, float tSea, const FrameState& st) {
    Vec3 p = ro + rd * tSea;

    if (tSea < 52.0f) {
        for (int i = 0; i < 2; ++i) {
            float wh = SEA_Y + oceanWaveHeight(p.x, p.z, st.time, tSea);
            float dy = wh - p.y;
            tSea += dy / std::min(-0.08f, rd.y);
            p = ro + rd * tSea;
        }
    }

    float dist = tSea;
    Vec3 N = oceanNormal(p.x, p.z, st.time, dist);
    Vec3 V = -rd;
    Vec3 L = st.sunDir;

    float NdotV = sat(dot(N, V));
    float fresnel = 0.03f + 0.74f * safePow(1.0f - NdotV, 3.8f);

    Vec3 R = reflect(rd, N);
    if (R.y < 0.015f) R.y = 0.015f + 0.02f * std::fabs(R.y);
    R = norm(R);
    Vec3 reflCol = evalSky(R, st, false) * 0.86f;

    Vec3 deepSea(0.015f, 0.070f, 0.132f);
    Vec3 shallowSea(0.040f, 0.160f, 0.195f);
    float crest = sat((p.y - SEA_Y) * 4.2f + 0.35f);
    Vec3 waterBody = mixv(deepSea, shallowSea, crest * 0.40f);

    float sunAlign = sat(dot(rd, L));
    waterBody += Vec3(0.20f, 0.12f, 0.04f) * crest * safePow(sunAlign, 2.5f) * 0.42f;

    Vec3 col = mixv(waterBody, reflCol, sat(fresnel));

    Vec3 H = norm(L + V);
    float NdotH = sat(dot(N, H));
    float broadPath = safePow(NdotH, 38.0f) * 0.64f;
    float tightSparkle = safePow(NdotH, 280.0f) * 2.10f;
    float distAtten = 1.0f / (1.0f + dist * 0.0018f);
    col += Vec3(1.42f, 0.72f, 0.22f) * broadPath * distAtten;
    col += Vec3(2.25f, 1.50f, 0.68f) * tightSparkle * distAtten;

    // Gentle animated shore surf lapping along base of cliff
    if (p.z > -7.2f && p.z < 1.5f) {
        float th = terrainHeight(p.x, p.z);
        float depth = SEA_Y - th;
        if (depth > -0.25f && depth < 1.35f) {
            float wavePulse = 0.5f + 0.5f * std::sin(depth * 13.0f + st.time * 2.3f + noise2(p.x * 1.7f, p.z * 1.7f) * 3.0f);
            float foamNoise = fbm2(p.x * 2.5f + st.time * 0.22f, p.z * 2.5f - st.time * 0.34f, 3);
            float shoreMask = 1.0f - smoothstep(0.05f, 0.90f, depth);
            float foam = shoreMask * smoothstep(0.30f, 0.70f, foamNoise * 0.68f + wavePulse * 0.45f);
            float ribbon = smoothstep(0.24f, 0.58f, depth) * (1.0f - smoothstep(0.58f, 1.10f, depth))
                         * smoothstep(0.52f, 0.86f, wavePulse * foamNoise * 1.35f);
            float totalFoam = sat(foam * 0.82f + ribbon * 0.48f);
            Vec3 foamCol(1.02f, 0.78f, 0.56f);
            col = mixv(col, foamCol, totalFoam);
            col = mixv(col, Vec3(0.11f, 0.24f, 0.24f), shoreMask * 0.32f * (1.0f - totalFoam));
        }
    }

    float fogT = 1.0f - std::exp(-dist * 0.0036f);
    Vec3 horizonFog = evalSky(norm(Vec3(rd.x, std::max(0.008f, rd.y + 0.025f), rd.z)), st, false) * 0.84f;
    col = mixv(col, horizonFog, sat(fogT * 0.68f));
    return col;
}

inline Vec3 shadeSolid(Vec3 ro, Vec3 rd, float t, const Hit& hit, const FrameState& st, const RayMask& mask) {
    Vec3 p = ro + rd * t;
    Vec3 N = calcNormal(p, st, mask, (hit.mat == MAT_LEAVES) ? 0.0050f : 0.0018f);
    Vec3 V = -rd;
    Vec3 L = st.sunDir;

    Vec3 albedo;
    float roughness, sss, bumpAmt;
    materialProps(hit.mat, p, hit.aux, albedo, roughness, sss, bumpAmt);

    if (bumpAmt > 0.001f) {
        float freq = (hit.mat == MAT_LEAVES) ? 18.0f : ((hit.mat == MAT_GRASS || hit.mat == MAT_CLIFF) ? 8.5f : 22.0f);
        Vec3 bn(
            noise3(p * freq + Vec3(0.13f, 0.0f, 0.0f)) - 0.5f,
            noise3(p * freq + Vec3(0.0f, 0.13f, 0.0f)) - 0.5f,
            noise3(p * freq + Vec3(0.0f, 0.0f, 0.13f)) - 0.5f
        );
        N = norm(N + bn * bumpAmt);
    }

    float ao = calcAO(p, N, st);
    float shadowBias = (hit.mat == MAT_GRASS || hit.mat == MAT_PEBBLE) ? 0.032f : 0.020f;
    float shadow = softShadow(p + N * shadowBias + L * 0.020f, L, 0.035f, 12.0f, 5.8f, st);

    float NdotL = dot(N, L);
    float wrapDiff = sat((NdotL + 0.30f) / 1.30f);
    Vec3 sunCol(1.90f, 1.08f, 0.46f);

    float skyFill = 0.5f + 0.5f * N.y;
    Vec3 skyCol(0.24f, 0.34f, 0.54f);
    Vec3 bounceCol(0.48f, 0.28f, 0.16f);
    float seaBounce = sat(-N.z * 0.5f + 0.5f) * sat(0.45f - N.y * 0.35f);

    Vec3 lighting = sunCol * (wrapDiff * shadow * 1.15f)
                  + skyCol * (skyFill * ao * 0.54f)
                  + bounceCol * ((0.20f + 0.35f * seaBounce) * ao);

    Vec3 H = norm(L + V);
    float specExp = mixf(48.0f, 10.0f, roughness);
    float spec = safePow(sat(dot(N, H)), specExp) * (1.0f - roughness) * 0.38f * shadow;
    Vec3 col = albedo * lighting + sunCol * spec;

    float NdotV = sat(dot(N, V));
    float fres = safePow(1.0f - NdotV, 2.7f);
    float backSun = smoothstep(-0.30f, 0.85f, dot(rd, L));
    float rimMask = (hit.mat == MAT_GRASS || hit.mat == MAT_CLIFF) ? 0.16f : 0.92f;
    float rimShadow = mixf(0.32f, 1.0f, shadow);
    col += Vec3(1.52f, 0.82f, 0.28f) * fres * (0.28f + 0.72f * backSun) * rimMask * rimShadow * ao * 0.65f;

    if (sss > 0.01f) {
        float trans = safePow(sat(dot(rd, L)), 2.4f);
        float thin = sat(0.42f + 0.58f * (1.0f - NdotV));
        Vec3 sssTint = (hit.mat == MAT_LEAVES) ? Vec3(1.32f, 0.84f, 0.18f) : Vec3(1.15f, 0.58f, 0.26f);
        col += albedo * sssTint * sss * (0.24f + 0.95f * trans) * thin * mixf(0.44f, 1.0f, shadow) * 0.85f;
    }

    float fogT = 1.0f - std::exp(-t * 0.0080f);
    Vec3 fogCol(0.92f, 0.52f, 0.26f);
    col = mixv(col, fogCol, sat(fogT * 0.28f));

    return col;
}

inline Vec3 traceRay(Vec3 ro, Vec3 rd, const FrameState& st) {
    float tSea = 1e9f;
    if (rd.y < -1e-4f) {
        float ts = (SEA_Y - ro.y) / rd.y;
        if (ts > 0.0f && ts < 480.0f) tSea = ts;
    }

    float tMax = std::min(tSea + 0.65f, 26.0f);
    Vec3 invRd = safeInvDir(rd);

    // Exact per-ray AABB intersection tests: skip untouched subsystems completely!
    RayMask mask;
    float tEnter = 1e9f, tExit = 0.0f;
    float a0, a1;
    mask.family  = st.familyBox.intersectRay(ro, invRd, tMax, a0, a1);
    if (mask.family)  { tEnter = std::min(tEnter, a0); tExit = std::max(tExit, a1); }
    mask.tree    = st.treeBox.intersectRay(ro, invRd, tMax, a0, a1);
    if (mask.tree)    { tEnter = std::min(tEnter, a0); tExit = std::max(tExit, a1); }
    mask.accents = st.accentsBox.intersectRay(ro, invRd, tMax, a0, a1);
    if (mask.accents) { tEnter = std::min(tEnter, a0); tExit = std::max(tExit, a1); }

    // Check if ray can reach the terrain slab (y < 1.6 and z > -6.4)
    bool canHitTerrain = false;
    if (rd.y < 0.0f) {
        float tTop = (1.55f - ro.y) / rd.y;
        float tBot = (SEA_Y - 1.2f - ro.y) / rd.y;
        float tTerrStart = std::max(0.05f, std::min(tTop, tBot));
        float tTerrEnd   = std::min(tMax, std::max(tTop, tBot));
        if (tTerrEnd >= tTerrStart) {
            float zAtStart = ro.z + rd.z * tTerrStart;
            if (zAtStart > -6.4f) {
                canHitTerrain = true;
                tEnter = std::min(tEnter, tTerrStart);
                tExit  = std::max(tExit,  tTerrEnd);
            }
        }
    }

    // Fast path: pure sky or open-sea ray (0 SDF march steps!)
    if (!mask.family && !mask.tree && !mask.accents && !canHitTerrain) {
        return (tSea < 480.0f) ? shadeOcean(ro, rd, tSea, st) : evalSky(rd, st, true);
    }

    float t = std::max(0.05f, tEnter - 0.04f);
    float marchEnd = std::min(tMax, tExit + 0.05f);
    Hit hit;
    bool hitSolid = false;

    for (int i = 0; i < 120; ++i) {
        Vec3 p = ro + rd * t;
        if (p.z < -6.4f && rd.z <= 0.0f) break;
        if (p.y > 5.4f && rd.y >= 0.0f) break;

        hit = mapScene(p, st, mask);
        float thresh = 0.00080f + 0.00028f * t;
        if (hit.d < thresh) {
            hitSolid = true;
            break;
        }
        t += hit.d;
        if (t >= marchEnd) break;
    }

    if (hitSolid && t < tSea + 0.15f) {
        Vec3 hp = ro + rd * t;
        if (hp.y < SEA_Y && tSea < t) {
            return shadeOcean(ro, rd, tSea, st);
        }
        return shadeSolid(ro, rd, t, hit, st, mask);
    }

    if (tSea < 480.0f) {
        return shadeOcean(ro, rd, tSea, st);
    }

    return evalSky(rd, st, true);
}

struct RenderStats {
    uint64_t nanCount = 0;
    double meanLuma = 0.0;
};

inline RenderStats renderFrame(int w, int h, int spp, const FrameState& st, std::vector<uint8_t>& outRgb) {
    outRgb.resize(size_t(w) * size_t(h) * 3);

    static constexpr float off1[1][2] = {{0.0f, 0.0f}};
    static constexpr float off4[4][2] = {
        {-0.375f, -0.125f}, { 0.375f,  0.125f},
        { 0.125f, -0.375f}, {-0.125f,  0.375f}
    };

    const int maxSpp = (spp >= 4) ? 4 : (spp >= 2 ? 2 : 1);
    const float invW = 1.0f / float(w);
    const float invH = 1.0f / float(h);
    const float aspect = float(w) / float(h);
    const float tanY = st.tanHalfFovY;
    const float tanX = tanY * aspect;

    std::atomic<uint64_t> nanPixels{0};
    double sumLuma = 0.0;

    #pragma omp parallel for schedule(dynamic, 4) reduction(+:sumLuma)
    for (int y = 0; y < h; ++y) {
        for (int x = 0; x < w; ++x) {
            auto sampleAt = [&](float ox, float oy) -> Vec3 {
                float u = (float(x) + 0.5f + ox) * invW;
                float v = (float(y) + 0.5f + oy) * invH;
                float ndcX = (2.0f * u - 1.0f) * tanX;
                float ndcY = (1.0f - 2.0f * v) * tanY;
                Vec3 rd = norm(st.camFwd + st.camRight * ndcX + st.camUp * ndcY);
                Vec3 c = traceRay(st.camEye, rd, st);
                if (!isFiniteV(c)) {
                    nanPixels.fetch_add(1, std::memory_order_relaxed);
                    return Vec3(0.0f);
                }
                return maxv(c, Vec3(0.0f));
            };

            Vec3 col(0.0f);
            if (maxSpp == 1) {
                col = sampleAt(off1[0][0], off1[0][1]);
            } else if (maxSpp == 2) {
                col = (sampleAt(off4[0][0], off4[0][1]) + sampleAt(off4[1][0], off4[1][1])) * 0.5f;
            } else {
                // Adaptive 2->4 rotated-grid supersampling: full 4 spp on edges & highlights, 2 spp on smooth gradients
                Vec3 c0 = sampleAt(off4[0][0], off4[0][1]);
                Vec3 c1 = sampleAt(off4[1][0], off4[1][1]);
                Vec3 diff = absv(c0 - c1);
                float maxDiff = std::max(diff.x, std::max(diff.y, diff.z));
                if (maxDiff > 0.032f) {
                    Vec3 c2 = sampleAt(off4[2][0], off4[2][1]);
                    Vec3 c3 = sampleAt(off4[3][0], off4[3][1]);
                    col = (c0 + c1 + c2 + c3) * 0.25f;
                } else {
                    col = (c0 + c1) * 0.5f;
                }
            }

            float vx = (float(x) + 0.5f) * invW - 0.5f;
            float vy = (float(y) + 0.5f) * invH - 0.5f;
            float vig = 1.0f - 0.25f * (vx * vx * 1.15f + vy * vy * 0.95f);
            col *= 1.05f * vig;

            col = acesTonemap(col);
            col = mixv(col, Vec3(col.x * 1.04f, col.y * 1.00f, col.z * 0.95f), 0.30f);
            col = linearToSrgb(col);

            float g = (hashF(uint32_t(x) * 1973u + uint32_t(y) * 9277u + uint32_t(st.frame) * 26699u) - 0.5f) * (1.8f / 255.0f);
            col = clampv(col + Vec3(g), 0.0f, 1.0f);

            sumLuma += double(0.2126f * col.x + 0.7152f * col.y + 0.0722f * col.z);

            size_t idx = (size_t(y) * size_t(w) + size_t(x)) * 3;
            outRgb[idx + 0] = uint8_t(col.x * 255.0f + 0.5f);
            outRgb[idx + 1] = uint8_t(col.y * 255.0f + 0.5f);
            outRgb[idx + 2] = uint8_t(col.z * 255.0f + 0.5f);
        }
    }

    RenderStats stats;
    stats.nanCount = nanPixels.load();
    stats.meanLuma = sumLuma / double(size_t(w) * size_t(h));
    return stats;
}

} // namespace fs

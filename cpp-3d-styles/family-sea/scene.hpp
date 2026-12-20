#pragma once
#include "math.hpp"
#include "sdf.hpp"
#include <array>
#include <vector>

namespace fs {

enum MaterialId : int {
    MAT_NONE = 0,
    MAT_GRASS,
    MAT_CLIFF,
    MAT_PEBBLE,
    MAT_BARK,
    MAT_LEAVES,
    MAT_SKIN,
    MAT_DAD_JACKET,
    MAT_DAD_PANTS,
    MAT_DAD_HAIR,
    MAT_MOM_DRESS,
    MAT_MOM_SHAWL,
    MAT_MOM_HAIR,
    MAT_BOY_SWEATER,
    MAT_BOY_PANTS,
    MAT_BOY_HAIR,
    MAT_SHOES,
    MAT_FLOWER
};

struct Hit {
    float d = 1e9f;
    int mat = MAT_NONE;
    float aux = 0.0f;
};

inline void mergeHit(Hit& a, float d, int mat, float aux = 0.0f) {
    if (d < a.d) {
        a.d = d;
        a.mat = mat;
        a.aux = aux;
    }
}

struct BranchSeg {
    Vec3 a, b;
    float r1, r2;
};

struct LeafPuff {
    Vec3 center;
    Vec3 radii;
    float phase;
    float sunBias;
};

struct CanopyGroup {
    BBox box;
    std::vector<LeafPuff> puffs;
};

struct GrassClump {
    Vec3 base;
    float height;
    float leanX;
    float leanZ;
    float spread;
    bool hasFlower;
};

struct Pebble {
    Vec3 center;
    Vec3 radii;
    float yaw;
};

constexpr float SEA_Y = -3.60f;

// Coastal headland edge curve z = cliffEdgeZ(x); sea extends toward -Z.
inline float cliffEdgeZ(float x) {
    return -1.24f + 0.30f * std::sin(x * 0.68f + 0.45f)
                  + 0.14f * std::cos(x * 1.35f - 0.25f)
                  + 0.11f * x;
}

// Smooth coastal bluff & stratified cliff heightfield
inline float terrainHeight(float x, float z) {
    float edge = cliffEdgeZ(x);
    float roll = 0.022f * std::sin(x * 0.52f + 0.3f) + 0.016f * std::cos(z * 0.62f - 0.4f);
    float dxT = x + 1.56f, dzT = z + 0.72f;
    float treeMound = 0.082f * std::exp(-(dxT * dxT + dzT * dzT) * 0.62f);
    float backRise = 0.085f * smoothstep(1.6f, 6.2f, z);
    float hTop = roll + treeMound + backRise;

    float dropDist = edge - z;
    if (dropDist <= 0.0f) return hTop;

    float cliffFall = 4.90f * smootherstep(0.0f, 3.2f, dropDist);
    float strata = 0.085f * std::sin(dropDist * 5.0f + x * 0.9f)
                 * smoothstep(0.20f, 0.85f, dropDist)
                 * (1.0f - smoothstep(2.2f, 3.1f, dropDist));
    float rockNoise = 0.075f * (fbm2(x * 1.35f, z * 1.35f, 3) - 0.5f)
                    * smoothstep(0.12f, 0.75f, dropDist);
    return hTop - cliffFall + strata + rockNoise;
}

inline Vec3 safeInvDir(Vec3 d) {
    auto inv = [](float v) { return std::fabs(v) > 1e-7f ? (1.0f / v) : (v >= 0.0f ? 1e7f : -1e7f); };
    return {inv(d.x), inv(d.y), inv(d.z)};
}

struct FrameState {
    int frame = 0;
    float u = 0.0f;
    float time = 0.0f;
    float aspect = 0.5625f;

    // Camera
    Vec3 camEye;
    Vec3 camTarget;
    Vec3 camFwd;
    Vec3 camRight;
    Vec3 camUp;
    float tanHalfFovY = 0.55f;

    // Golden-hour sun
    Vec3 sunDir;
    Vec3 invSunDir;

    // Family base & animation state
    Vec3 dadBase, boyBase, momBase;
    Vec3 handClasp;
    float dadBreath = 0.0f;
    float momBreath = 0.0f;
    float boyBreath = 0.0f;
    float breeze = 0.0f;

    // Father joints
    Vec3 dadHead, dadNeckTop, dadNeckBot;
    Vec3 dadLSh, dadLElb, dadLWrist;
    Vec3 dadRSh, dadRElb, dadRWrist;
    // Mother joints
    Vec3 momHead, momNeckTop, momNeckBot;
    Vec3 momLSh, momLElb, momLWrist;
    Vec3 momRSh, momRElb, momRWrist;
    std::array<Vec3, 9> momHairRoot;
    std::array<Vec3, 9> momHairMid;
    std::array<Vec3, 9> momHairTip;
    // Boy joints
    Vec3 boyHead, boyNeckTop, boyNeckBot;
    Vec3 boyLSh, boyLElb, boyLWrist;
    Vec3 boyRSh, boyRElb, boyRWrist;

    // Tree structure
    std::vector<BranchSeg> treeBranches;
    std::vector<CanopyGroup> canopyGroups;

    // Ground accents
    std::vector<GrassClump> grassClumps;
    std::vector<Pebble> pebbles;

    // Acceleration BBoxes
    BBox dadBox, boyBox, momBox, familyBox;
    BBox treeTrunkBox, treeCanopyBox, treeBox;
    BBox accentsBox;

    void init(int f, int totalFrames, float asp) {
        frame = f;
        u = totalFrames > 1 ? float(f) / float(totalFrames - 1) : 0.0f;
        time = float(f) / 24.0f;
        aspect = asp;

        float camEase = mixf(u, smootherstep(0.0f, 1.0f, u), 0.45f);

        // High-angle camera looking clearly down at the family & out across the sea to the sunset horizon
        if (aspect < 1.0f) {
            Vec3 eye0(0.54f, 4.45f, 5.65f);
            Vec3 eye1(0.20f, 3.78f, 4.50f);
            Vec3 tgt0(-0.08f, 1.30f, -4.40f);
            Vec3 tgt1(-0.02f, 1.32f, -4.85f);
            camEye = mixv(eye0, eye1, camEase);
            camTarget = mixv(tgt0, tgt1, camEase);
            tanHalfFovY = std::tan(29.0f * PI / 180.0f);
        } else {
            Vec3 eye0(0.68f, 4.42f, 5.75f);
            Vec3 eye1(0.28f, 3.80f, 4.65f);
            Vec3 tgt0(-0.18f, 1.34f, -4.40f);
            Vec3 tgt1(-0.10f, 1.36f, -4.85f);
            camEye = mixv(eye0, eye1, camEase);
            camTarget = mixv(tgt0, tgt1, camEase);
            tanHalfFovY = std::tan(25.5f * PI / 180.0f);
        }

        camFwd = norm(camTarget - camEye);
        camRight = norm(cross(camFwd, Vec3(0.0f, 1.0f, 0.0f)));
        camUp = cross(camRight, camFwd);

        // Low golden-hour sun hovering gracefully above the sea horizon, slightly right of center
        sunDir = norm(Vec3(0.145f, 0.112f, -0.9830f));
        invSunDir = safeInvDir(sunDir);

        // Gentle coastal sea breeze
        breeze = std::sin(time * 1.35f) * 0.65f + std::sin(time * 2.50f + 1.1f) * 0.35f;
        dadBreath = 0.008f * std::sin(time * 1.40f);
        momBreath = 0.007f * std::sin(time * 1.55f + 1.2f);
        boyBreath = 0.006f * std::sin(time * 1.90f + 2.4f);

        // Family standing side by side on the bluff overlooking the sea (-Z)
        float dadX = -0.23f, dadZ = 0.08f;
        float boyX =  0.29f, boyZ = 0.04f;
        float momX =  0.82f, momZ = 0.09f;

        dadBase = Vec3(dadX, terrainHeight(dadX, dadZ), dadZ);
        boyBase = Vec3(boyX, terrainHeight(boyX, boyZ), boyZ);
        momBase = Vec3(momX, terrainHeight(momX, momZ), momZ);

        // Shared hand-clasp point cleanly silhouetted against the sunlit sea between boy & mother
        float handSwing = 0.015f * std::sin(time * 1.20f + 0.4f);
        handClasp = Vec3(
            0.550f + 0.005f * std::sin(time * 0.9f),
            0.5f * (boyBase.y + momBase.y) + 0.770f + 0.009f * std::cos(time * 1.20f),
            0.062f + handSwing
        );

        // ---- Father joints (height ~1.80m, natural softly sloping shoulders) ----
        float dSway = 0.007f * std::sin(time * 0.95f);
        dadNeckBot = dadBase + Vec3(dSway, 1.44f + dadBreath, -0.008f);
        dadNeckTop = dadBase + Vec3(dSway, 1.545f + dadBreath, -0.015f);
        dadHead    = dadBase + Vec3(dSway, 1.665f + dadBreath, -0.020f);
        dadLSh     = dadBase + Vec3(-0.175f + dSway, 1.368f + dadBreath, 0.006f);
        dadLElb    = dadBase + Vec3(-0.208f + dSway, 1.090f + dadBreath * 0.5f, 0.022f);
        dadLWrist  = dadBase + Vec3(-0.198f + dSway, 0.835f, -0.012f);
        dadRSh     = dadBase + Vec3( 0.175f + dSway, 1.368f + dadBreath, 0.006f);
        dadRElb    = dadBase + Vec3( 0.206f + dSway, 1.095f + dadBreath * 0.5f, 0.018f);
        dadRWrist  = dadBase + Vec3( 0.188f + dSway, 0.845f, -0.012f);

        // ---- Mother joints (height ~1.63m) ----
        float mSway = 0.008f * std::sin(time * 1.05f + 0.7f);
        momNeckBot = momBase + Vec3(mSway, 1.31f + momBreath, -0.008f);
        momNeckTop = momBase + Vec3(mSway, 1.41f + momBreath, -0.015f);
        momHead    = momBase + Vec3(mSway, 1.515f + momBreath, -0.020f);
        momLSh     = momBase + Vec3(-0.150f + mSway, 1.265f + momBreath, 0.005f);
        momLElb    = momBase + Vec3(-0.205f + mSway * 0.6f, 1.020f + momBreath * 0.4f, 0.016f);
        momLWrist  = handClasp + Vec3(0.024f, 0.026f, 0.004f);
        momRSh     = momBase + Vec3( 0.150f + mSway, 1.265f + momBreath, 0.005f);
        momRElb    = momBase + Vec3( 0.188f + mSway, 1.015f + momBreath * 0.4f, 0.016f);
        momRWrist  = momBase + Vec3( 0.176f + mSway, 0.800f, -0.010f);

        // Mother's flowing long wavy hair locks down her back (graceful natural U-curve)
        for (int i = 0; i < 9; ++i) {
            float frac = (float(i) / 8.0f) * 2.0f - 1.0f;
            float lenMul = 1.0f - 0.28f * frac * frac;
            float sw = 0.022f * std::sin(time * 1.75f + i * 0.75f) + 0.022f * breeze;
            momHairRoot[i] = momHead + Vec3(frac * 0.090f, 0.016f - 0.016f * std::fabs(frac), 0.072f - 0.022f * frac * frac);
            momHairMid[i]  = momHead + Vec3(frac * 0.114f + sw * 0.45f, -0.190f * lenMul, 0.094f - 0.015f * frac * frac);
            momHairTip[i]  = momHead + Vec3(frac * 0.122f + sw * 1.15f, -0.390f * lenMul, 0.080f + 0.012f * std::sin(time * 1.5f + i));
        }

        // ---- Little Boy joints (height ~1.04m) ----
        float bSway = 0.007f * std::sin(time * 1.2f + 1.5f);
        boyNeckBot = boyBase + Vec3(bSway, 0.76f + boyBreath, -0.005f);
        boyNeckTop = boyBase + Vec3(bSway, 0.82f + boyBreath, -0.010f);
        boyHead    = boyBase + Vec3(bSway + 0.007f * std::sin(time * 0.7f), 0.928f + boyBreath, -0.014f);
        boyLSh     = boyBase + Vec3(-0.124f + bSway, 0.725f + boyBreath, 0.005f);
        boyLElb    = boyBase + Vec3(-0.160f + bSway, 0.575f, 0.014f);
        boyLWrist  = boyBase + Vec3(-0.150f + bSway, 0.445f, -0.010f);
        boyRSh     = boyBase + Vec3( 0.122f + bSway, 0.725f + boyBreath, 0.005f);
        boyRElb    = boyBase + Vec3( 0.192f + bSway * 0.5f, 0.675f, 0.010f);
        boyRWrist  = handClasp + Vec3(-0.024f, -0.010f, -0.004f);

        // Tight bounding boxes
        dadBox = BBox();
        dadBox.expand(dadBase + Vec3(-0.32f, -0.05f, -0.22f));
        dadBox.expand(dadBase + Vec3( 0.32f,  1.86f,  0.24f));

        boyBox = BBox();
        boyBox.expand(boyBase + Vec3(-0.24f, -0.05f, -0.20f));
        boyBox.expand(boyBase + Vec3( 0.36f,  1.10f,  0.20f));
        boyBox.expand(handClasp, 0.10f);

        momBox = BBox();
        momBox.expand(momBase + Vec3(-0.40f, -0.05f, -0.32f));
        momBox.expand(momBase + Vec3( 0.34f,  1.70f,  0.34f));
        momBox.expand(handClasp, 0.10f);

        familyBox = BBox();
        familyBox.expand(dadBox.bmin); familyBox.expand(dadBox.bmax);
        familyBox.expand(boyBox.bmin); familyBox.expand(boyBox.bmax);
        familyBox.expand(momBox.bmin); familyBox.expand(momBox.bmax);

        buildTree();
        buildGroundAccents();
    }

    void buildTree() {
        treeBranches.clear();
        canopyGroups.clear();
        treeTrunkBox = BBox();
        treeCanopyBox = BBox();

        float tx = -1.56f, tz = -0.72f;
        float ty = terrainHeight(tx, tz) - 0.05f;
        Vec3 root(tx, ty, tz);

        auto addSeg = [&](Vec3 a, Vec3 b, float r1, float r2) {
            treeBranches.push_back({a, b, r1, r2});
            treeTrunkBox.expand(a, r1 + 0.05f);
            treeTrunkBox.expand(b, r2 + 0.05f);
        };

        // Gnarled coastal roots gripping the headland
        addSeg(root + Vec3(0.0f, 0.19f, 0.0f), root + Vec3( 0.48f, -0.05f,  0.22f), 0.14f, 0.040f);
        addSeg(root + Vec3(0.0f, 0.19f, 0.0f), root + Vec3(-0.44f, -0.07f,  0.26f), 0.14f, 0.040f);
        addSeg(root + Vec3(0.0f, 0.16f, 0.0f), root + Vec3( 0.28f, -0.14f, -0.46f), 0.13f, 0.036f);
        addSeg(root + Vec3(0.0f, 0.16f, 0.0f), root + Vec3(-0.36f, -0.15f, -0.38f), 0.13f, 0.036f);

        float tSwayX = 0.048f * breeze;
        float tSwayZ = 0.025f * std::sin(time * 1.20f + 0.6f);

        // Sweeping leaning trunk
        Vec3 p0 = root + Vec3(0.00f, 0.00f,  0.00f);
        Vec3 p1 = root + Vec3(0.11f, 0.66f, -0.07f);
        Vec3 p2 = root + Vec3(0.32f, 1.36f, -0.16f) + Vec3(tSwayX * 0.25f, 0.0f, tSwayZ * 0.25f);
        Vec3 p3 = root + Vec3(0.58f, 2.02f, -0.24f) + Vec3(tSwayX * 0.60f, 0.0f, tSwayZ * 0.60f);
        Vec3 p4 = root + Vec3(0.82f, 2.62f, -0.32f) + Vec3(tSwayX * 1.00f, 0.0f, tSwayZ * 1.00f);

        addSeg(p0, p1, 0.215f, 0.168f);
        addSeg(p1, p2, 0.168f, 0.132f);
        addSeg(p2, p3, 0.132f, 0.098f);
        addSeg(p3, p4, 0.098f, 0.064f);

        // Primary & secondary visible limbs weaving gracefully into the canopy
        Vec3 b1a = p3 + Vec3(0.48f, 0.42f, -0.10f) + Vec3(tSwayX * 1.30f, 0.01f * breeze, tSwayZ);
        Vec3 b1b = b1a + Vec3(0.62f, 0.22f, -0.08f) + Vec3(tSwayX * 1.75f, 0.02f * breeze, tSwayZ * 1.2f);
        Vec3 b1c = b1a + Vec3(0.30f, 0.46f, -0.18f) + Vec3(tSwayX * 1.55f, 0.01f * breeze, tSwayZ);
        addSeg(p3, b1a, 0.082f, 0.048f);
        addSeg(b1a, b1b, 0.048f, 0.020f);
        addSeg(b1a, b1c, 0.040f, 0.017f);

        Vec3 b2a = p4 + Vec3(-0.24f, 0.56f, -0.05f) + Vec3(tSwayX * 1.25f, 0.0f, tSwayZ);
        Vec3 b2b = b2a + Vec3( 0.34f, 0.36f, -0.10f) + Vec3(tSwayX * 1.65f, 0.01f * breeze, tSwayZ * 1.2f);
        Vec3 b2c = b2a + Vec3(-0.34f, 0.28f,  0.08f) + Vec3(tSwayX * 1.40f, 0.0f, tSwayZ);
        addSeg(p4, b2a, 0.064f, 0.040f);
        addSeg(b2a, b2b, 0.040f, 0.018f);
        addSeg(b2a, b2c, 0.036f, 0.017f);

        Vec3 b3a = p2 + Vec3(-0.46f, 0.56f, -0.04f) + Vec3(tSwayX * 0.90f, 0.0f, tSwayZ);
        Vec3 b3b = b3a + Vec3(-0.48f, 0.36f,  0.05f) + Vec3(tSwayX * 1.20f, -0.01f * breeze, tSwayZ);
        Vec3 b3c = b3a + Vec3(-0.08f, 0.48f, -0.12f) + Vec3(tSwayX * 1.10f, 0.0f, tSwayZ);
        addSeg(p2, b3a, 0.090f, 0.052f);
        addSeg(b3a, b3b, 0.052f, 0.020f);
        addSeg(b3a, b3c, 0.044f, 0.018f);

        Vec3 b4a = p2 + Vec3(0.22f, 0.42f, -0.56f) + Vec3(tSwayX, 0.0f, tSwayZ * 1.2f);
        Vec3 b4b = b4a + Vec3(0.36f, 0.26f, -0.44f) + Vec3(tSwayX * 1.35f, 0.01f * breeze, tSwayZ * 1.4f);
        addSeg(p2, b4a, 0.074f, 0.042f);
        addSeg(b4a, b4b, 0.042f, 0.018f);

        Vec3 b5a = p2 + Vec3(-0.30f, 0.50f, 0.40f) + Vec3(tSwayX * 0.85f, 0.0f, tSwayZ);
        addSeg(p2, b5a, 0.068f, 0.028f);

        // Airy, finely textured painterly foliage tufts swaying gently in the coastal breeze
        auto buildCanopyBough = [&](Vec3 anchor, Vec3 spread, int count, int seedBase, float sunBiasBase) {
            CanopyGroup grp;
            for (int i = 0; i < count; ++i) {
                uint32_t s = uint32_t(seedBase + i * 97);
                float a = float(i) * 2.399963f + hashF(s) * 0.5f;
                float rFrac = std::sqrt((float(i) + 0.45f) / float(count));
                float yOff = (hashF(s + 1) - 0.42f) * 2.0f;
                Vec3 local(
                    std::cos(a) * rFrac * spread.x,
                    yOff * spread.y * (1.0f - 0.35f * rFrac),
                    std::sin(a) * rFrac * spread.z
                );
                float ph = hashF(s + 2) * TAU;
                float w1 = std::sin(time * 2.6f + ph);
                float w2 = std::cos(time * 4.1f + ph * 1.6f);
                Vec3 sway(
                    0.064f * w1 + 0.026f * w2 + 0.040f * breeze,
                    0.022f * w2,
                    0.034f * std::sin(time * 2.0f + ph * 0.7f)
                );
                Vec3 c = anchor + local + sway;
                float baseR = mixf(0.115f, 0.225f, hashF(s + 3) * (1.0f - 0.28f * rFrac));
                Vec3 rad(
                    baseR * mixf(0.95f, 1.35f, hashF(s + 4)),
                    baseR * mixf(0.50f, 0.76f, hashF(s + 5)),
                    baseR * mixf(0.90f, 1.25f, hashF(s + 6))
                );
                float sunB = sat(sunBiasBase + 0.28f * (local.x / std::max(0.2f, spread.x))
                                             + 0.25f * (local.y / std::max(0.2f, spread.y)));
                grp.puffs.push_back({c, rad, ph, sunB});
                float pad = std::max({rad.x, rad.y, rad.z}) + 0.10f;
                grp.box.expand(c, pad);
            }
            treeCanopyBox.expand(grp.box.bmin);
            treeCanopyBox.expand(grp.box.bmax);
            canopyGroups.push_back(std::move(grp));
        };

        buildCanopyBough(b1b + Vec3( 0.08f, 0.14f, -0.04f), Vec3(0.72f, 0.25f, 0.56f), 18, 100, 0.84f);
        buildCanopyBough(b1c + Vec3( 0.04f, 0.12f, -0.02f), Vec3(0.60f, 0.27f, 0.50f), 15, 200, 0.80f);
        buildCanopyBough(b2b + Vec3(-0.08f, 0.16f, -0.02f), Vec3(0.68f, 0.29f, 0.58f), 18, 300, 0.74f);
        buildCanopyBough(b2c + Vec3(-0.10f, 0.14f,  0.02f), Vec3(0.58f, 0.25f, 0.50f), 14, 400, 0.52f);
        buildCanopyBough(b3b + Vec3(-0.06f, 0.16f,  0.04f), Vec3(0.66f, 0.27f, 0.54f), 16, 500, 0.36f);
        buildCanopyBough(b4b + Vec3( 0.06f, 0.14f, -0.08f), Vec3(0.58f, 0.24f, 0.52f), 14, 600, 0.76f);
        buildCanopyBough(b5a + Vec3( 0.02f, 0.16f,  0.10f), Vec3(0.50f, 0.24f, 0.44f), 11, 700, 0.34f);

        treeBox = BBox();
        treeBox.expand(treeTrunkBox.bmin); treeBox.expand(treeTrunkBox.bmax);
        treeBox.expand(treeCanopyBox.bmin); treeBox.expand(treeCanopyBox.bmax);
    }

    void buildGroundAccents() {
        grassClumps.clear();
        pebbles.clear();
        accentsBox = BBox();

        // Warm coastal limestone stones nestled near tree roots & headland edges
        for (int i = 0; i < 16; ++i) {
            float rx = mixf(-2.1f, 2.1f, hashF(uint32_t(i * 91 + 5)));
            float edge = cliffEdgeZ(rx);
            float rz = edge + mixf(0.10f, 2.2f, sq(hashF(uint32_t(i * 53 + 17))));
            if (std::fabs(rx - 0.30f) < 0.92f && std::fabs(rz - 0.10f) < 0.52f) continue;
            float ry = terrainHeight(rx, rz);
            float s = mixf(0.035f, 0.078f, sq(hashF(uint32_t(i * 17 + 3))));
            Vec3 rad(s * mixf(1.0f, 1.50f, hashF(uint32_t(i * 19))),
                     s * mixf(0.28f, 0.45f, hashF(uint32_t(i * 23))),
                     s * mixf(0.90f, 1.30f, hashF(uint32_t(i * 29))));
            Vec3 c(rx, ry + rad.y * 0.20f, rz);
            pebbles.push_back({c, rad, hashF(uint32_t(i * 31)) * TAU});
            accentsBox.expand(c, std::max({rad.x, rad.y, rad.z}) + 0.02f);
        }

        // Lush meadow grass tufts clustered naturally along cliff rim & around tree roots
        for (int i = 0; i < 40; ++i) {
            float rx = mixf(-2.3f, 2.3f, hashF(uint32_t(i * 113 + 7)));
            float edge = cliffEdgeZ(rx);
            float zOff = (i < 22)
                ? mixf(0.05f, 0.55f, hashF(uint32_t(i * 67 + 23)))
                : mixf(0.55f, 2.35f, hashF(uint32_t(i * 67 + 23)));
            float rz = edge + zOff;
            if (std::fabs(rx - 0.30f) < 0.88f && std::fabs(rz - 0.12f) < 0.55f) continue;
            float ry = terrainHeight(rx, rz);
            float h = mixf(0.085f, 0.170f, hashF(uint32_t(i * 41 + 9)));
            float ph = hashF(uint32_t(i * 43 + 13)) * TAU;
            float lx = 0.044f * std::sin(time * 2.2f + ph) + 0.034f * breeze;
            float lz = -0.022f + 0.016f * std::cos(time * 1.8f + ph);
            bool flw = (i % 5 == 0);
            GrassClump gc{Vec3(rx, ry - 0.012f, rz), h, lx, lz, mixf(0.028f, 0.045f, hashF(uint32_t(i * 71))), flw};
            grassClumps.push_back(gc);
            accentsBox.expand(gc.base + Vec3(0.0f, h * 0.5f, 0.0f), h + 0.09f);
        }
    }
};

// ---------------- Character SDF Evaluators ----------------

inline void evalFather(Vec3 p, const FrameState& st, Hit& best) {
    if (st.dadBox.distToPoint(p) >= best.d) return;

    Vec3 b = st.dadBase;
    float br = st.dadBreath;

    // Boots
    float dShoes = 1e9f;
    for (int side : {-1, 1}) {
        Vec3 heel = b + Vec3(side * 0.115f, 0.048f,  0.038f);
        Vec3 toe  = b + Vec3(side * 0.120f, 0.042f, -0.090f);
        dShoes = std::min(dShoes, sdRoundCone(p, heel, toe, 0.050f, 0.042f));
    }
    mergeHit(best, dShoes, MAT_SHOES);

    // Tapered clay trousers
    float dPants = 1e9f;
    for (int side : {-1, 1}) {
        Vec3 ank = b + Vec3(side * 0.115f, 0.075f, 0.012f);
        Vec3 kne = b + Vec3(side * 0.108f, 0.480f, 0.004f);
        Vec3 hip = b + Vec3(side * 0.094f, 0.890f, 0.006f);
        float leg = smin(sdRoundCone(p, ank, kne, 0.062f, 0.076f),
                         sdRoundCone(p, kne, hip, 0.076f, 0.094f), 0.04f);
        dPants = std::min(dPants, leg);
    }
    dPants = smin(dPants, sdEllipsoid(p - (b + Vec3(0.0f, 0.88f, 0.005f)), Vec3(0.168f, 0.11f, 0.115f)), 0.045f);
    mergeHit(best, dPants, MAT_DAD_PANTS);

    // Tailored casual maritime chore coat
    float dTorso = sdRoundCone(p,
        b + Vec3(0.0f, 0.86f + br * 0.4f, 0.004f),
        b + Vec3(0.0f, 1.35f + br,        0.000f),
        0.156f, 0.162f);
    float dUpperBack = sdEllipsoid(p - (b + Vec3(0.0f, 1.22f + br, 0.002f)), Vec3(0.184f, 0.21f, 0.122f));
    float dCoat = smin(dTorso, dUpperBack, 0.065f);
    float dHem = sdRoundBox(p - (b + Vec3(0.0f, 0.90f + br * 0.3f, 0.005f)), Vec3(0.146f, 0.088f, 0.086f), 0.042f);
    dCoat = smin(dCoat, dHem, 0.060f);
    float dTrapsL = sdRoundCone(p, st.dadNeckBot + Vec3(0.0f, -0.025f, 0.004f), st.dadLSh, 0.062f, 0.058f);
    float dTrapsR = sdRoundCone(p, st.dadNeckBot + Vec3(0.0f, -0.025f, 0.004f), st.dadRSh, 0.062f, 0.058f);
    dCoat = smin(dCoat, std::min(dTrapsL, dTrapsR), 0.054f);
    float dCollar = sdCapsule(p, st.dadNeckBot + Vec3(-0.054f, 0.012f, 0.018f),
                                 st.dadNeckBot + Vec3( 0.054f, 0.012f, 0.018f), 0.040f);
    dCoat = smin(dCoat, dCollar, 0.026f);

    float dLArm = smin(sdRoundCone(p, st.dadLSh, st.dadLElb, 0.058f, 0.050f),
                       sdRoundCone(p, st.dadLElb, st.dadLWrist, 0.050f, 0.043f), 0.042f);
    float dRArm = smin(sdRoundCone(p, st.dadRSh, st.dadRElb, 0.058f, 0.050f),
                       sdRoundCone(p, st.dadRElb, st.dadRWrist, 0.050f, 0.043f), 0.042f);
    dCoat = smin(dCoat, std::min(dLArm, dRArm), 0.044f);
    mergeHit(best, dCoat, MAT_DAD_JACKET);

    // Skin: neck, head, ears, hands
    float dSkin = sdCapsule(p, st.dadNeckBot, st.dadNeckTop, 0.054f);
    Vec3 qH = rotX(p - st.dadHead, 0.05f);
    dSkin = smin(dSkin, sdEllipsoid(qH, Vec3(0.103f, 0.123f, 0.111f)), 0.028f);
    for (int side : {-1, 1}) {
        dSkin = smin(dSkin, sdEllipsoid(p - (st.dadHead + Vec3(side * 0.101f, -0.012f, 0.004f)), Vec3(0.017f, 0.031f, 0.015f)), 0.010f);
    }
    dSkin = std::min(dSkin, sdEllipsoid(p - (st.dadLWrist + Vec3(0.006f, -0.046f, -0.005f)), Vec3(0.034f, 0.050f, 0.029f)));
    dSkin = std::min(dSkin, sdEllipsoid(p - (st.dadRWrist + Vec3(-0.006f, -0.046f, -0.005f)), Vec3(0.034f, 0.050f, 0.029f)));
    mergeHit(best, dSkin, MAT_SKIN);

    // Neat sculpted dark chestnut hair
    Vec3 qHair = p - (st.dadHead + Vec3(0.0f, 0.024f, 0.014f));
    float dHair = sdEllipsoid(qHair, Vec3(0.110f, 0.120f, 0.116f))
                + 0.0036f * std::sin(qHair.x * 46.0f + qHair.y * 20.0f);
    dHair = smin(dHair, sdEllipsoid(p - (st.dadHead + Vec3(0.0f, 0.060f, 0.008f)), Vec3(0.102f, 0.086f, 0.107f)), 0.028f);
    float napeCut = (st.dadHead.y - 0.064f) - p.y + 0.022f * std::fabs(qHair.x) * 4.0f;
    dHair = smax(dHair, napeCut, 0.020f);
    mergeHit(best, dHair, MAT_DAD_HAIR);
}

inline void evalMother(Vec3 p, const FrameState& st, Hit& best) {
    if (st.momBox.distToPoint(p) >= best.d) return;

    Vec3 b = st.momBase;
    float br = st.momBreath;

    // Dainty clay flats
    float dShoes = 1e9f;
    for (int side : {-1, 1}) {
        Vec3 heel = b + Vec3(side * 0.088f, 0.038f,  0.034f);
        Vec3 toe  = b + Vec3(side * 0.090f, 0.034f, -0.078f);
        dShoes = std::min(dShoes, sdRoundCone(p, heel, toe, 0.041f, 0.033f));
    }
    mergeHit(best, dShoes, MAT_SHOES);

    // Lower legs, slender neck, head, right hand & warm hand-clasp with little boy
    float dSkin = 1e9f;
    for (int side : {-1, 1}) {
        dSkin = std::min(dSkin, sdRoundCone(p, b + Vec3(side * 0.088f, 0.055f, 0.01f),
                                               b + Vec3(side * 0.082f, 0.39f, 0.005f), 0.038f, 0.050f));
    }
    dSkin = std::min(dSkin, sdCapsule(p, st.momNeckBot, st.momNeckTop, 0.044f));
    Vec3 qH = rotX(p - st.momHead, 0.04f);
    dSkin = smin(dSkin, sdEllipsoid(qH, Vec3(0.093f, 0.111f, 0.101f)), 0.024f);
    dSkin = std::min(dSkin, sdEllipsoid(p - (st.momRWrist + Vec3(-0.004f, -0.040f, -0.005f)), Vec3(0.028f, 0.043f, 0.024f)));
    float dClasp = smin(
        sdCapsule(p, st.momLWrist, st.handClasp, 0.028f),
        sdEllipsoid(p - st.handClasp, Vec3(0.038f, 0.035f, 0.031f)),
        0.018f);
    dSkin = std::min(dSkin, dClasp);
    mergeHit(best, dSkin, MAT_SKIN);

    // Flowing pleated terracotta-coral linen midi dress
    float skirtT = sat((1.01f - (p.y - b.y)) / 0.69f);
    float skirtSway = (0.025f * st.breeze + 0.014f * std::sin(st.time * 2.1f)) * skirtT * skirtT;
    Vec3 skirtAxisBot = b + Vec3(skirtSway, 0.32f, 0.015f + 0.010f * skirtT);
    Vec3 skirtAxisTop = b + Vec3(0.0f, 1.01f + br * 0.5f, 0.0f);
    float ang = std::atan2(p.x - b.x, p.z - b.z);
    float pleats = (0.018f * std::sin(ang * 7.0f + st.time * 1.4f * skirtT)
                  + 0.009f * std::cos(ang * 11.0f - 0.5f)) * skirtT;
    Vec3 ps = p;
    ps.z = b.z + (p.z - b.z) * 1.18f;
    float dSkirt = sdRoundCone(ps, skirtAxisBot, skirtAxisTop, 0.264f + pleats, 0.124f);
    dSkirt = smax(dSkirt, (b.y + 0.305f + 0.014f * std::sin(ang * 7.0f)) - p.y, 0.024f);

    // Graceful bodice & soft sloped shoulders
    float dBodice = sdRoundCone(p, b + Vec3(0.0f, 0.99f + br * 0.5f, 0.0f),
                                   b + Vec3(0.0f, 1.28f + br, 0.0f), 0.118f, 0.144f);
    dBodice = smin(dBodice, sdEllipsoid(p - (b + Vec3(0.0f, 1.19f + br, 0.0f)), Vec3(0.160f, 0.142f, 0.108f)), 0.05f);
    float dShL = sdRoundCone(p, st.momNeckBot + Vec3(0.0f, -0.025f, 0.004f), st.momLSh, 0.050f, 0.050f);
    float dShR = sdRoundCone(p, st.momNeckBot + Vec3(0.0f, -0.025f, 0.004f), st.momRSh, 0.050f, 0.050f);
    dBodice = smin(dBodice, std::min(dShL, dShR), 0.045f);

    float dLArm = smin(sdRoundCone(p, st.momLSh, st.momLElb, 0.048f, 0.040f),
                       sdRoundCone(p, st.momLElb, st.momLWrist, 0.040f, 0.032f), 0.044f);
    float dRArm = smin(sdRoundCone(p, st.momRSh, st.momRElb, 0.048f, 0.040f),
                       sdRoundCone(p, st.momRElb, st.momRWrist, 0.040f, 0.032f), 0.044f);

    float dDress = smin(dSkirt, dBodice, 0.055f);
    dDress = smin(dDress, std::min(dLArm, dRArm), 0.036f);
    mergeHit(best, dDress, MAT_MOM_DRESS, pleats * 25.0f);

    // Clean continuous warm-linen waist belt wrapping smoothly around her waist
    float dBelt = sdEllipsoid(p - (b + Vec3(0.0f, 1.005f + br * 0.5f, 0.004f)), Vec3(0.144f, 0.022f, 0.126f));
    mergeHit(best, dBelt, MAT_MOM_SHAWL);

    // Long flowing wavy espresso hair seen from behind
    Vec3 qHair = p - (st.momHead + Vec3(0.0f, 0.022f, 0.016f));
    float dHair = sdEllipsoid(qHair, Vec3(0.109f, 0.121f, 0.115f));
    for (int i = 0; i < 9; ++i) {
        float edgeScale = (i == 0 || i == 8) ? 0.80f : 1.0f;
        float strand = smin(sdRoundCone(p, st.momHairRoot[i], st.momHairMid[i], 0.043f * edgeScale, 0.041f * edgeScale),
                            sdRoundCone(p, st.momHairMid[i],  st.momHairTip[i], 0.041f * edgeScale, 0.027f * edgeScale), 0.032f);
        dHair = smin(dHair, strand, 0.028f);
    }
    dHair += 0.0036f * std::sin((p.y - b.y) * 32.0f + (p.x - b.x) * 16.0f);
    mergeHit(best, dHair, MAT_MOM_HAIR);
}

inline void evalBoy(Vec3 p, const FrameState& st, Hit& best) {
    if (st.boyBox.distToPoint(p) >= best.d) return;

    Vec3 b = st.boyBase;
    float br = st.boyBreath;

    // Cute sneakers
    float dShoes = 1e9f;
    for (int side : {-1, 1}) {
        Vec3 heel = b + Vec3(side * 0.072f, 0.036f,  0.028f);
        Vec3 toe  = b + Vec3(side * 0.075f, 0.032f, -0.066f);
        dShoes = std::min(dShoes, sdRoundCone(p, heel, toe, 0.038f, 0.032f));
    }
    mergeHit(best, dShoes, MAT_SHOES);

    // Coastal-teal trousers
    float dPants = 1e9f;
    for (int side : {-1, 1}) {
        Vec3 ank = b + Vec3(side * 0.072f, 0.062f, 0.008f);
        Vec3 hip = b + Vec3(side * 0.066f, 0.455f, 0.004f);
        dPants = std::min(dPants, sdRoundCone(p, ank, hip, 0.046f, 0.062f));
    }
    dPants = smin(dPants, sdEllipsoid(p - (b + Vec3(0.0f, 0.455f, 0.004f)), Vec3(0.122f, 0.082f, 0.092f)), 0.034f);
    mergeHit(best, dPants, MAT_BOY_PANTS);

    // Cozy warm honey-gold knit jumper
    float dSw = sdRoundCone(p, b + Vec3(0.0f, 0.475f + br * 0.4f, 0.004f),
                               b + Vec3(0.0f, 0.720f + br, 0.0f), 0.118f, 0.122f);
    dSw = smin(dSw, sdEllipsoid(p - (b + Vec3(0.0f, 0.615f + br, 0.0f)), Vec3(0.134f, 0.140f, 0.106f)), 0.040f);
    float dHem = sdRoundBox(p - (b + Vec3(0.0f, 0.495f + br * 0.3f, 0.004f)), Vec3(0.104f, 0.048f, 0.074f), 0.028f);
    dSw = smin(dSw, dHem, 0.036f);
    float dShL = sdRoundCone(p, st.boyNeckBot + Vec3(0.0f, -0.02f, 0.003f), st.boyLSh, 0.042f, 0.042f);
    float dShR = sdRoundCone(p, st.boyNeckBot + Vec3(0.0f, -0.02f, 0.003f), st.boyRSh, 0.042f, 0.042f);
    dSw = smin(dSw, std::min(dShL, dShR), 0.034f);

    float dLArm = smin(sdRoundCone(p, st.boyLSh, st.boyLElb, 0.042f, 0.036f),
                       sdRoundCone(p, st.boyLElb, st.boyLWrist, 0.036f, 0.029f), 0.028f);
    float dRArm = smin(sdRoundCone(p, st.boyRSh, st.boyRElb, 0.042f, 0.035f),
                       sdRoundCone(p, st.boyRElb, st.boyRWrist, 0.035f, 0.028f), 0.028f);
    dSw = smin(dSw, std::min(dLArm, dRArm), 0.030f);
    mergeHit(best, dSw, MAT_BOY_SWEATER);

    // Skin: neck, child head looking up in wonder, ears, hands
    float dSkin = sdCapsule(p, st.boyNeckBot, st.boyNeckTop, 0.040f);
    Vec3 qH = rotX(p - st.boyHead, 0.10f);
    dSkin = smin(dSkin, sdEllipsoid(qH, Vec3(0.093f, 0.103f, 0.097f)), 0.022f);
    for (int side : {-1, 1}) {
        dSkin = smin(dSkin, sdEllipsoid(p - (st.boyHead + Vec3(side * 0.090f, -0.010f, 0.004f)), Vec3(0.016f, 0.026f, 0.014f)), 0.009f);
    }
    dSkin = std::min(dSkin, sdEllipsoid(p - (st.boyLWrist + Vec3(0.005f, -0.030f, -0.004f)), Vec3(0.024f, 0.034f, 0.022f)));
    dSkin = std::min(dSkin, sdCapsule(p, st.boyRWrist, st.handClasp, 0.024f));
    mergeHit(best, dSkin, MAT_SKIN);

    // Tousled boy hair with cute tufts
    Vec3 qHair = p - (st.boyHead + Vec3(0.0f, 0.020f, 0.012f));
    float dHair = sdEllipsoid(qHair, Vec3(0.101f, 0.103f, 0.103f));
    dHair = smin(dHair, sdSphere(p, st.boyHead + Vec3(-0.038f, 0.086f,  0.018f), 0.050f), 0.024f);
    dHair = smin(dHair, sdSphere(p, st.boyHead + Vec3( 0.046f, 0.080f,  0.008f), 0.046f), 0.024f);
    dHair = smin(dHair, sdSphere(p, st.boyHead + Vec3( 0.010f, 0.096f, -0.012f), 0.044f), 0.022f);
    dHair += 0.0038f * std::sin(qHair.x * 50.0f + qHair.z * 42.0f);
    float napeCut = (st.boyHead.y - 0.052f) - p.y;
    dHair = smax(dHair, napeCut, 0.016f);
    mergeHit(best, dHair, MAT_BOY_HAIR);
}

// ---------------- Leaning Tree SDF Evaluator ----------------

inline void evalTree(Vec3 p, const FrameState& st, Hit& best) {
    if (st.treeBox.distToPoint(p) >= best.d) return;

    // 1. Gnarled trunk & branches (Lipschitz-safe bark relief — zero grazing silhouette artifacts!)
    if (st.treeTrunkBox.distToPoint(p) < best.d) {
        float dBark = 1e9f;
        for (const auto& seg : st.treeBranches) {
            float ds = sdRoundCone(p, seg.a, seg.b, seg.r1, seg.r2);
            dBark = smin(dBark, ds, 0.046f);
        }
        if (dBark < 0.06f) {
            float barkRidge = 0.005f * (fbm3(Vec3(p.x * 8.0f, p.y * 2.8f, p.z * 8.0f), 2) - 0.5f);
            dBark = (dBark + barkRidge) * 0.90f;
        }
        mergeHit(best, dBark, MAT_BARK);
    }

    // 2. Crisp multi-tier painterly leafy canopy
    if (st.treeCanopyBox.distToPoint(p) < best.d) {
        float dLeaf = 1e9f;
        float bestSun = 0.5f;
        for (const auto& grp : st.canopyGroups) {
            if (grp.box.distToPoint(p) >= std::min(best.d, dLeaf) + 0.09f) continue;
            for (const auto& pf : grp.puffs) {
                Vec3 q = p - pf.center;
                float rMax = pf.radii.x + 0.11f;
                float curLim = std::min(best.d, dLeaf) + rMax;
                if (len2(q) > curLim * curLim) continue;
                float d = sdEllipsoid(q, pf.radii);
                float h = 0.0f;
                dLeaf = sminBlend(dLeaf, d, 0.036f, h);
                bestSun = mixf(bestSun, pf.sunBias, h);
            }
        }
        if (dLeaf < 0.15f) {
            Vec3 windShift(st.time * 0.24f, -st.time * 0.09f, st.time * 0.15f);
            float nCoarse = fbm3(p * 6.2f - windShift, 3) - 0.5f;
            float nFine   = noise3(p * 17.5f - windShift * 1.5f) - 0.5f;
            dLeaf += nCoarse * 0.086f + nFine * 0.028f;
            dLeaf *= 0.78f;
        }
        mergeHit(best, dLeaf, MAT_LEAVES, bestSun);
    }
}

// ---------------- Ray-Filtered Complete Scene SDF ----------------

struct RayMask {
    bool family = true;
    bool tree = true;
    bool accents = true;
};

inline Hit mapScene(Vec3 p, const FrameState& st, const RayMask& mask) {
    Hit best;

    // 1. Coastal headland & cliff terrain
    if (p.z > -6.4f && p.y < 2.2f) {
        float h = terrainHeight(p.x, p.z);
        float edge = cliffEdgeZ(p.x);
        float dropDist = edge - p.z;
        float lip = mixf(0.68f, 0.38f, smoothstep(-0.25f, 0.35f, dropDist));
        float dTerr = (p.y - h) * lip;
        int mat = (dropDist > 0.22f || h < -0.22f) ? MAT_CLIFF : MAT_GRASS;
        float aux = smoothstep(0.05f, 0.45f, dropDist);
        mergeHit(best, dTerr, mat, aux);
    }

    // 2. Family
    if (mask.family && st.familyBox.distToPoint(p) < best.d) {
        evalFather(p, st, best);
        evalBoy(p, st, best);
        evalMother(p, st, best);
    }

    // 3. Leaning coastal tree
    if (mask.tree) {
        evalTree(p, st, best);
    }

    // 4. Ground accents (smooth stones & delicate meadow grass tufts)
    if (mask.accents && st.accentsBox.distToPoint(p) < best.d) {
        for (const auto& pb : st.pebbles) {
            Vec3 q = p - pb.center;
            if (len2(q) > 0.12f) continue;
            mergeHit(best, sdEllipsoid(rotY(q, pb.yaw), pb.radii), MAT_PEBBLE);
        }
        for (const auto& gc : st.grassClumps) {
            Vec3 q = p - gc.base;
            if (len2(q) > 0.14f) continue;
            float sp = gc.spread;
            Vec3 t1 = gc.base + Vec3(gc.leanX + sp,        gc.height,        gc.leanZ - sp * 0.4f);
            Vec3 t2 = gc.base + Vec3(gc.leanX - sp * 1.1f, gc.height * 0.84f, gc.leanZ + sp * 0.6f);
            Vec3 t3 = gc.base + Vec3(gc.leanX + sp * 0.2f, gc.height * 0.76f, gc.leanZ - sp * 0.9f);
            Vec3 t4 = gc.base + Vec3(gc.leanX - sp * 0.4f, gc.height * 0.68f, gc.leanZ + sp * 0.8f);
            float dG = sdRoundCone(p, gc.base, t1, 0.010f, 0.0032f);
            dG = std::min(dG, sdRoundCone(p, gc.base, t2, 0.009f, 0.0030f));
            dG = std::min(dG, sdRoundCone(p, gc.base, t3, 0.009f, 0.0030f));
            dG = std::min(dG, sdRoundCone(p, gc.base, t4, 0.008f, 0.0028f));
            mergeHit(best, dG, MAT_GRASS, -1.0f);
            if (gc.hasFlower) {
                mergeHit(best, sdSphere(p, t1 + Vec3(0.0f, 0.007f, 0.0f), 0.011f), MAT_FLOWER);
            }
        }
    }

    return best;
}

inline float mapShadow(Vec3 p, const FrameState& st, bool checkFam, bool checkTree, bool checkTerr) {
    Hit best;
    if (checkFam && st.familyBox.distToPoint(p) < best.d) {
        evalFather(p, st, best);
        evalBoy(p, st, best);
        evalMother(p, st, best);
    }
    if (checkTree) {
        evalTree(p, st, best);
    }
    if (checkTerr && p.z > -6.4f && p.y < 2.2f) {
        float h = terrainHeight(p.x, p.z);
        float edge = cliffEdgeZ(p.x);
        float dropDist = edge - p.z;
        float lip = mixf(0.68f, 0.38f, smoothstep(-0.25f, 0.35f, dropDist));
        float dTerr = (p.y - h) * lip;
        if (dTerr < best.d) best.d = dTerr;
    }
    return best.d;
}

// ---------------- Band-Limited Animated Golden-Hour Ocean Waves (Zero Distant Moire!) ----------------

inline float oceanWaveHeight(float x, float z, float time, float dist) {
    // Per-octave distance attenuation eliminates distant horizon aliasing/moire completely!
    float f1 = 1.0f / (1.0f + dist * 0.0040f);
    float f2 = 1.0f / (1.0f + dist * 0.0100f);
    float f3 = 1.0f / (1.0f + dist * 0.0240f);
    float f4 = 1.0f / (1.0f + dist * 0.0550f);
    float f5 = 1.0f / (1.0f + dist * 0.1100f);

    float h = 0.135f * f1 * std::sin(z * 0.68f - time * 1.48f + 0.18f * x + 0.45f * std::sin(x * 0.32f))
            + 0.072f * f2 * std::sin(z * 1.42f - time * 2.15f - 0.58f * x)
            + 0.038f * f3 * std::sin(z * 2.65f - time * 2.88f + 1.25f * x);
    if (f4 > 0.08f) {
        h += 0.022f * f4 * std::sin(z * 4.80f - time * 3.58f - 2.25f * x);
        h += 0.024f * f3 * (fbm2(x * 1.05f + time * 0.16f, z * 1.45f - time * 0.72f, 2) - 0.5f);
    }
    if (f5 > 0.10f) {
        h += 0.012f * f5 * std::sin(z * 8.40f - time * 4.35f + 3.40f * x);
    }
    return h;
}

inline Vec3 oceanNormal(float x, float z, float time, float dist) {
    float eps = std::max(0.038f, dist * 0.0022f);
    float hL = oceanWaveHeight(x - eps, z, time, dist);
    float hR = oceanWaveHeight(x + eps, z, time, dist);
    float hD = oceanWaveHeight(x, z - eps, time, dist);
    float hU = oceanWaveHeight(x, z + eps, time, dist);
    return norm(Vec3(hL - hR, 2.0f * eps, hD - hU));
}

// ---------------- Rich Golden-Hour Sunset Sky & Clouds ----------------

inline Vec3 evalSky(Vec3 rd, const FrameState& st, bool includeSunDisk = true) {
    float y = sat(rd.y);
    float sunCos = sat(dot(rd, st.sunDir));

    Vec3 colHorizon(1.16f, 0.52f, 0.18f);
    Vec3 colMidLow (0.86f, 0.36f, 0.21f);
    Vec3 colMidHigh(0.38f, 0.28f, 0.42f);
    Vec3 colZenith (0.12f, 0.19f, 0.36f);

    Vec3 sky = mixv(colHorizon, colMidLow, smoothstep(0.0f, 0.095f, y));
    sky = mixv(sky, colMidHigh, smoothstep(0.075f, 0.21f, y));
    sky = mixv(sky, colZenith, smoothstep(0.17f, 0.42f, y));

    float sunGlowWide = safePow(sunCos, 6.0f);
    float sunGlowMid  = safePow(sunCos, 40.0f);
    sky += Vec3(0.55f, 0.23f, 0.05f) * sunGlowWide * 0.52f;
    sky += Vec3(0.95f, 0.50f, 0.15f) * sunGlowMid * 0.62f;

    float hBand = std::exp(-std::fabs(rd.y) * 22.0f);
    sky += Vec3(0.42f, 0.20f, 0.06f) * hBand * (0.38f + 0.62f * sunGlowWide);

    if (rd.y > 0.012f) {
        float planeT = 1.0f / (rd.y + 0.095f);
        float cx = rd.x * planeT * 0.68f + st.time * 0.016f;
        float cz = rd.z * planeT * 0.46f - st.time * 0.007f;
        float c1 = fbm2(cx * 1.10f + 2.8f, cz * 1.50f - 1.2f, 4);
        float c2 = fbm2(cx * 2.45f - 4.7f, cz * 3.05f + 1.9f, 3);
        float density = smoothstep(0.42f, 0.74f, c1 * 0.72f + c2 * 0.28f);
        density *= smoothstep(0.016f, 0.085f, rd.y) * (1.0f - smoothstep(0.36f, 0.72f, rd.y));

        Vec3 cloudDark(0.24f, 0.17f, 0.29f);
        Vec3 cloudMid (0.90f, 0.42f, 0.24f);
        Vec3 cloudLit (1.55f, 0.88f, 0.36f);
        float lit = sat(0.16f + 0.82f * safePow(sunCos, 2.2f) + 0.38f * (1.0f - c2));
        Vec3 cloudCol = mixv(cloudDark, cloudMid, smoothstep(0.10f, 0.58f, lit));
        cloudCol = mixv(cloudCol, cloudLit, smoothstep(0.54f, 0.96f, lit));

        sky = mixv(sky, cloudCol, density * 0.82f);
    }

    if (includeSunDisk) {
        float sunDisk = smoothstep(0.99905f, 0.99962f, sunCos);
        float sunHalo = safePow(sunCos, 320.0f);
        sky += Vec3(1.90f, 1.05f, 0.36f) * sunHalo * 0.90f;
        sky += Vec3(2.90f, 2.05f, 1.02f) * sunDisk;
    }

    return sky;
}

} // namespace fs

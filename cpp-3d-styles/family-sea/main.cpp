#include "io.hpp"
#include "render.hpp"

#include <chrono>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <filesystem>
#include <string>
#include <vector>

#ifdef _OPENMP
#include <omp.h>
#endif

int main(int argc, char** argv) {
    int width = 1080;
    int height = 1920;
    int totalFrames = 144;
    int startFrame = 0;
    int endFrame = -1;
    int stepFrame = 1;
    int spp = 4;
    std::string outDir = "frames";
    std::string stillPath;
    int stillFrame = -1;

    for (int i = 1; i < argc; ++i) {
        if (std::strcmp(argv[i], "--width") == 0 && i + 1 < argc) {
            width = std::atoi(argv[++i]);
        } else if (std::strcmp(argv[i], "--height") == 0 && i + 1 < argc) {
            height = std::atoi(argv[++i]);
        } else if (std::strcmp(argv[i], "--frames") == 0 && i + 1 < argc) {
            totalFrames = std::atoi(argv[++i]);
        } else if (std::strcmp(argv[i], "--start") == 0 && i + 1 < argc) {
            startFrame = std::atoi(argv[++i]);
        } else if (std::strcmp(argv[i], "--end") == 0 && i + 1 < argc) {
            endFrame = std::atoi(argv[++i]);
        } else if (std::strcmp(argv[i], "--step") == 0 && i + 1 < argc) {
            stepFrame = std::max(1, std::atoi(argv[++i]));
        } else if (std::strcmp(argv[i], "--spp") == 0 && i + 1 < argc) {
            spp = std::atoi(argv[++i]);
        } else if (std::strcmp(argv[i], "--out-dir") == 0 && i + 1 < argc) {
            outDir = argv[++i];
        } else if (std::strcmp(argv[i], "--still") == 0 && i + 1 < argc) {
            stillPath = argv[++i];
        } else if (std::strcmp(argv[i], "--frame") == 0 && i + 1 < argc) {
            stillFrame = std::atoi(argv[++i]);
        } else {
            std::fprintf(stderr, "Unknown arg: %s\n", argv[i]);
            return 2;
        }
    }

    int threads = 1;
#ifdef _OPENMP
    threads = omp_get_max_threads();
#endif

    const float aspect = float(width) / float(height);
    std::vector<uint8_t> rgb;

    // Single still mode (PNG or PPM based on extension)
    if (!stillPath.empty()) {
        int f = (stillFrame >= 0) ? stillFrame : 0;
        std::filesystem::path p(stillPath);
        if (p.has_parent_path()) std::filesystem::create_directories(p.parent_path());

        auto t0 = std::chrono::steady_clock::now();
        fs::FrameState st;
        st.init(f, totalFrames, aspect);
        auto stats = fs::renderFrame(width, height, spp, st, rgb);
        bool ok = (p.extension() == ".ppm")
            ? fs::writePPM(stillPath, width, height, rgb)
            : fs::writePNG(stillPath, width, height, rgb);
        auto t1 = std::chrono::steady_clock::now();
        double sec = std::chrono::duration<double>(t1 - t0).count();
        std::printf("Still frame %d (%dx%d, %d spp, %d threads) -> %s | %.2fs | meanLuma=%.3f | NaNs=%llu\n",
                    f, width, height, spp, threads, stillPath.c_str(), sec, stats.meanLuma,
                    static_cast<unsigned long long>(stats.nanCount));
        return ok ? 0 : 1;
    }

    // Sequence mode (writes frame_0000.ppm ..)
    if (endFrame < 0 || endFrame >= totalFrames) endFrame = totalFrames - 1;
    std::filesystem::create_directories(outDir);

    auto seqT0 = std::chrono::steady_clock::now();
    uint64_t totalNans = 0;
    int rendered = 0;

    std::printf("Rendering frames %d..%d (step %d) of %d at %dx%d, %d spp on %d threads -> %s\n",
                startFrame, endFrame, stepFrame, totalFrames, width, height, spp, threads, outDir.c_str());
    std::fflush(stdout);

    for (int f = startFrame; f <= endFrame; f += stepFrame) {
        auto ft0 = std::chrono::steady_clock::now();
        fs::FrameState st;
        st.init(f, totalFrames, aspect);
        auto stats = fs::renderFrame(width, height, spp, st, rgb);
        totalNans += stats.nanCount;

        char fname[64];
        std::snprintf(fname, sizeof(fname), "frame_%04d.ppm", f);
        std::string fullPath = outDir + "/" + fname;
        if (!fs::writePPM(fullPath, width, height, rgb)) {
            std::fprintf(stderr, "Failed to write %s\n", fullPath.c_str());
            return 1;
        }
        ++rendered;
        auto ft1 = std::chrono::steady_clock::now();
        double fsec = std::chrono::duration<double>(ft1 - ft0).count();
        if (rendered == 1 || rendered % 12 == 0 || f == endFrame) {
            double elapsed = std::chrono::duration<double>(ft1 - seqT0).count();
            std::printf("  [%3d/%3d] frame %04d | %.2fs (elapsed %.1fs) | luma=%.3f | NaNs=%llu\n",
                        rendered, (endFrame - startFrame) / stepFrame + 1, f, fsec, elapsed,
                        stats.meanLuma, static_cast<unsigned long long>(stats.nanCount));
            std::fflush(stdout);
        }
    }

    auto seqT1 = std::chrono::steady_clock::now();
    double totalSec = std::chrono::duration<double>(seqT1 - seqT0).count();
    std::printf("DONE: %d frames at %dx%d (%d spp) in %.2fs (%.2fs/frame) | total NaNs=%llu\n",
                rendered, width, height, spp, totalSec, rendered > 0 ? totalSec / rendered : 0.0,
                static_cast<unsigned long long>(totalNans));
    return (totalNans == 0) ? 0 : 3;
}

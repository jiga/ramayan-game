// Diffuse light transport for a fixed sunset. See https://developers.openai.com/blog/building-afterlight-with-astra
// Build with c++ -O3 -std=c++17 -pthread. Input and output use little-endian order.
#include <algorithm>
#include <array>
#include <atomic>
#include <chrono>
#include <cmath>
#include <cstdint>
#include <fstream>
#include <iostream>
#include <thread>
#include <vector>

using namespace std;
constexpr float pi = 3.141592654f;
constexpr float epsilon = 0.00045f;

struct Vec {
    float x = 0, y = 0, z = 0;
    float operator[](int i) const { return i == 0 ? x : i == 1 ? y : z; }
    Vec operator+(Vec b) const { return {x + b.x, y + b.y, z + b.z}; }
    Vec operator-(Vec b) const { return {x - b.x, y - b.y, z - b.z}; }
    Vec operator*(Vec b) const { return {x * b.x, y * b.y, z * b.z}; }
    Vec operator*(float b) const { return {x * b, y * b, z * b}; }
};
float dot(Vec a, Vec b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
Vec cross(Vec a, Vec b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
Vec unit(Vec a) { return a * (1 / sqrtf(dot(a, a))); }
Vec low(Vec a, Vec b) { return {min(a.x, b.x), min(a.y, b.y), min(a.z, b.z)}; }
Vec high(Vec a, Vec b) { return {max(a.x, b.x), max(a.y, b.y), max(a.z, b.z)}; }

struct Scene {
    Vec sun, sunlight, sky;
    float water;
    Vec origin;
    float pitch, width, height, depth, vertices, indices;
};
struct Vertex {
    Vec point, normal, reflectance;
};
static_assert(sizeof(Scene) == 19 * sizeof(float) && sizeof(Vertex) == 9 * sizeof(float));

struct Triangle {
    Vec p, u, v, n, color;
    Vec center() const { return p + (u + v) * (1.f / 3); }
    float hit(Vec o, Vec d) const {
        Vec h = cross(d, v);
        float det = dot(u, h);
        if (abs(det) < 1e-10f)
            return -1;
        Vec r = o - p;
        float a = dot(r, h) / det;
        if (a < 0 || a > 1)
            return -1;
        Vec q = cross(r, u);
        float b = dot(d, q) / det;
        return b < 0 || a + b > 1 ? -1 : dot(v, q) / det;
    }
};
struct Box {
    Vec lo{1e9f, 1e9f, 1e9f}, hi{-1e9f, -1e9f, -1e9f};
    void include(Vec p) {
        lo = low(lo, p);
        hi = high(hi, p);
    }
    void include(const Triangle &t) {
        include(t.p);
        include(t.p + t.u);
        include(t.p + t.v);
    }
    bool hit(Vec o, Vec inverse, float limit) const {
        Vec l = (lo - o) * inverse, r = (hi - o) * inverse;
        Vec a = low(l, r), b = high(l, r);
        return max(max(a.x, a.y), max(a.z, 0.f)) <= min(min(b.x, b.y), min(b.z, limit));
    }
};
struct Node {
    Box box;
    int start = 0, end = 0, axis = -1;
};

// Split by triangle centres. Each leaf holds at most six candidate intersections.
class Tree {
    vector<Triangle> triangles;
    vector<Node> nodes;
    int build(int begin, int end, int depth = 0) {
        Box bounds, centers;
        for (int i = begin; i < end; i++) {
            bounds.include(triangles[i]);
            centers.include(triangles[i].center());
        }
        int id = int(nodes.size());
        nodes.push_back({bounds, begin, end, -1});
        if (end - begin <= 6 || depth >= 94)
            return id;
        Vec extent = centers.hi - centers.lo;
        int k = extent.y > extent.x ? 1 : 0;
        if (extent.z > extent[k])
            k = 2;
        float split = (centers.lo[k] + centers.hi[k]) * .5f;
        auto it = partition(triangles.begin() + begin, triangles.begin() + end,
                            [=](const Triangle &t) { return t.center()[k] < split; });
        int mid = int(it - triangles.begin());
        if (mid == begin || mid == end)
            mid = begin + (end - begin) / 2;
        int l = build(begin, mid, depth + 1), r = build(mid, end, depth + 1);
        nodes[id] = {bounds, l, r, k};
        return id;
    }

  public:
    Tree(const vector<Vertex> &vertices, const vector<uint32_t> &indices) {
        triangles.reserve(indices.size() / 3);
        for (size_t i = 0; i < indices.size(); i += 3) {
            const auto &a = vertices.at(indices[i]);
            const auto &b = vertices.at(indices[i + 1]);
            const auto &c = vertices.at(indices[i + 2]);
            Vec u = b.point - a.point, v = c.point - a.point;
            Vec n = cross(u, v);
            if (dot(n, n) < 1e-18f)
                continue;
            Vec albedo = (a.reflectance + b.reflectance + c.reflectance) * (1.f / 3);
            triangles.push_back({a.point, u, v, unit(n), albedo});
        }
        build(0, int(triangles.size()));
        cout << triangles.size() << " triangles, " << nodes.size() << " nodes" << endl;
    }
    const Triangle *trace(Vec p, Vec d, float &distance, bool shadow = false) const {
        Vec inv{1 / d.x, 1 / d.y, 1 / d.z};
        const Triangle *hit = nullptr;
        array<int, 96> stack{};
        int top = 1;
        while (top) {
            const auto &node = nodes[stack[--top]];
            if (!node.box.hit(p, inv, distance))
                continue;
            if (node.axis >= 0) {
                bool back = d[node.axis] < 0;
                stack[top++] = back ? node.start : node.end;
                stack[top++] = back ? node.end : node.start;
            } else {
                for (int i = node.start; i < node.end; i++) {
                    float t = triangles[i].hit(p, d);
                    if (t <= epsilon || t >= distance)
                        continue;
                    if (shadow)
                        return &triangles[i];
                    distance = t;
                    hit = &triangles[i];
                }
            }
        }
        return hit;
    }
};

struct Random {
    uint32_t state;
    float next() {
        state ^= state << 13;
        state ^= state >> 17;
        state ^= state << 5;
        return (state >> 8) * (1.f / 16777216);
    }
};
// A cosine-weighted direction cancels the Lambertian factor at each bounce.
Vec direction(Vec n, float t, float phi) {
    Vec x = unit(cross(abs(n.y) < .95f ? Vec{0, 1, 0} : Vec{0, 0, 1}, n));
    Vec y = cross(n, x);
    return n * sqrtf(1 - t) + (x * cosf(phi) + y * sinf(phi)) * sqrtf(t);
}
struct Pixel {
    uint8_t r, g, b, sky;
};
struct Glow {
    uint8_t r, g, b;
};
uint8_t pack(float c) { return uint8_t(roundf(255 * sqrtf(clamp(c * .125f, 0.f, 1.f)))); }
struct Stats {
    uint64_t paths = 0, rays = 0, shadows = 0;
    array<double, 5> energy{};
};

Pixel sample(const Scene &s, const Tree &tree, Vec p, Vec n, int samples, uint32_t seed, Stats &stats,
             Glow *window = nullptr) {
    if (dot(n, n) < .5f)
        return {0, 0, 0, 255};
    Random rng{seed * 2654435761u + 1};
    stats.paths += samples;
    Vec light, direct;
    int open = 0;
    float start = rng.next();
    p = p + n * (epsilon * 2);
    for (int j = 0; j < samples; j++) {
        float angle = 2 * pi * fmodf(start + j * .618033989f, 1.f);
        Vec d = direction(n, (j + .5f) / samples, angle);
        Vec o = p, weight{1, 1, 1};
        for (int depth = 0; depth <= 5; ++depth) {
            bool sea = d.y < 0 && o.y > s.water;
            float distance = sea ? (s.water - o.y) / d.y : 1e6f;
            stats.rays++;
            const auto *hit = tree.trace(o, d, distance);
            if (!hit && sea) {
                if (depth == 5)
                    break;
                // Match the mean sea plane to the water shader. Ripples remain a live reflection.
                float fresnel = .027f + .973f * powf(1 + d.y, 5.f);
                float reflected = .17f + .73f * fresnel;
                Vec scatter = weight * Vec{.006f, .035f, .039f} * (pi * (1 - reflected));
                light = light + scatter;
                weight = weight * reflected;
                o = o + d * distance;
                o.y = s.water + epsilon;
                d.y = -d.y;
                continue;
            }
            if (!hit) {
                if (!depth)
                    open++;
                else {
                    Vec value = weight * s.sky;
                    stats.energy[depth - 1] += value.x + value.y + value.z;
                    light = light + value;
                }
                break;
            }
            if (hit->color.x < 0) {
                // Visible windows contribute even when indirect light is off.
                Vec value = weight * hit->color * -pi;
                if (depth == 0)
                    direct = direct + value;
                else
                    light = light + value;
                break;
            }
            if (depth == 5 || dot(hit->n, d) > 0)
                break;
            weight = weight * hit->color;
            o = o + d * distance + hit->n * (epsilon * 2);
            float sun = dot(hit->n, s.sun);
            if (sun > 0) {
                stats.shadows++;
                float far = 1e6f;
                if (!tree.trace(o, s.sun, far, true)) {
                    Vec value = weight * s.sunlight * sun;
                    light = light + value;
                    stats.energy[depth] += value.x + value.y + value.z;
                }
            }
            if (depth >= 1) {
                if (rng.next() > .45f)
                    break;
                weight = weight * (1.f / .45f);
            }
            float t = rng.next();
            d = direction(hit->n, t, 2 * pi * rng.next());
        }
    }
    if (window) {
        direct = direct * (1.f / samples);
        *window = {pack(direct.x), pack(direct.y), pack(direct.z)};
    }
    light = light * (1.f / samples);
    return {pack(light.x), pack(light.y), pack(light.z), uint8_t(roundf(255.f * open / samples))};
}

int main(int argc, char **argv) {
    if (argc < 3) {
        cerr << "trace scene.bin daylight.bin [samples]\n";
        return 1;
    }
    int samples = argc < 4 ? 768 : stoi(argv[3]);
    if (samples < 1 || samples > 8192)
        return 1;
    auto start = chrono::steady_clock::now();
    ifstream src(argv[1], ios::binary);
    Scene s{};
    src.read(reinterpret_cast<char *>(&s), sizeof(s));
    if (!src || !(s.vertices > 0 && s.indices > 0 && s.width > 0 && s.height > 0 && s.depth > 0)) {
        cerr << "Invalid scene header. Export the archery scene first.\n";
        return 1;
    }
    vector<Vertex> points(int(s.vertices));
    vector<uint32_t> indices(int(s.indices));
    src.read(reinterpret_cast<char *>(points.data()), points.size() * sizeof(Vertex));
    src.read(reinterpret_cast<char *>(indices.data()), indices.size() * sizeof(uint32_t));
    if (!src || points.empty() || indices.empty() || indices.size() % 3)
        return 1;
    Tree tree(points, indices);
    int width = int(s.width), height = int(s.height), depth = int(s.depth);
    int count = width * height * depth;
    int sites = int(points.size());
    vector<Pixel> output(sites + count * 6);
    vector<Glow> windows(sites);
    constexpr int threads = 5;
    array<Stats, threads> totals{};
    array<thread, threads> jobs;
    atomic<int> cursor{0};
    for (int worker = 0; worker < threads; worker++)
        jobs[worker] = thread([&, worker] {
            auto &stats = totals[worker];
            for (;;) {
                int first = cursor.fetch_add(64);
                if (first >= int(output.size()))
                    break;
                for (int i = first; i < min(first + 64, int(output.size())); i++) {
                    if (i < sites) {
                        const auto &vertex = points[i];
                        // Put more paths into the small bevels and seams close to Rama.
                        bool near = abs(vertex.point.x) < 4 && abs(vertex.point.z) < 10;
                        int paths = near ? 2 * samples : samples;
                        output[i] = sample(s, tree, vertex.point, vertex.normal, paths, i, stats, &windows[i]);
                    } else {
                        int j = (i - sites) % count;
                        Vec cell{float(j % width), float(j / width % height), float(j / (width * height))};
                        constexpr Vec sides[] = {{1, 0, 0},  {0, 1, 0},  {0, 0, 1},
                                                 {-1, 0, 0}, {0, -1, 0}, {0, 0, -1}};
                        Vec n = sides[(i - sites) / count];
                        output[i] = sample(s, tree, s.origin + cell * s.pitch, n, 2 * samples, i, stats);
                    }
                }
            }
        });
    for (auto &job : jobs)
        job.join();
    ofstream dst(argv[2], ios::binary);
    dst.write(reinterpret_cast<char *>(output.data()), output.size() * sizeof(Pixel));
    dst.write(reinterpret_cast<char *>(windows.data()), windows.size() * sizeof(Glow));
    if (!dst)
        return 1;
    Stats all{};
    for (const auto &t : totals) {
        all.paths += t.paths;
        all.rays += t.rays;
        all.shadows += t.shadows;
        for (int i = 0; i < 5; i++)
            all.energy[i] += t.energy[i];
    }
    cout << sites << " vertices, " << count << " probes, " << samples << " samples\n"
         << all.paths << " paths, " << all.rays << " path segments, " << all.shadows
         << " sun rays\nSun and sky energy by bounce:";
    for (double value : all.energy)
        cout << " " << value;
    cout << "\n" << chrono::duration<double>(chrono::steady_clock::now() - start).count() << " seconds\n";
    return 0;
}

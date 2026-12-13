// A texel holds (value, algotype, damage, ideal). All columns are zero-based.
const header = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
`;

export const triangle = header + `
void main() {
  vec2 corner = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(2.0 * corner - 1.0, 0.0, 1.0);
}`;

const grid = header + `
uniform sampler2D cells;
uniform sampler2D prefix;
uniform bool insertion;
const ivec2 dx = ivec2(1, 0);
const float bubble = 0.0, insertRule = 1.0, selection = 2.0;
const float working = 0.0, anchor = 2.0;
vec4 cell(ivec2 p) { return texelFetch(cells, p, 0); }
bool sortedLeft(ivec2 p) {
  return !insertion || (int(texelFetch(prefix, p, 0).r) & 1) == 0;
}
`;

// Prefix maximum of the last event strictly before p. Broken edges reset
// sortedness (even), active inversions invalidate it (odd).
export const scan = grid + `
uniform int stride;
out float latest;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  latest = 0.0;
  for (int i = 0; i < 8 && p.x >= 0; ++i, p.x -= stride) {
    if (stride == 1) {
      if (p.x < 2) break;
      vec4 b = cell(p - dx), a = cell(p - 2 * dx);
      if (a.z != working || b.z != working) {
        latest = float(2 * p.x);
        break;
      }
      if (a.x > b.x) {
        latest = float(2 * p.x + 1);
        break;
      }
    } else {
      latest = max(latest, texelFetch(prefix, p, 0).r);
    }
  }
}`;

export const propose = grid + `
uniform uint roundKey;
uniform float probability;
out vec2 proposal;

// The low bit chooses bubble direction independently of the activation draw.
uint draw(ivec2 p) {
  uint x = uint(p.y * textureSize(cells, 0).x + p.x) ^ roundKey;
  x = (x ^ (x >> 16)) * 0x7feb352du;
  x = (x ^ (x >> 15)) * 0x846ca68bu;
  return x ^ (x >> 16);
}
bool fires(uint bits) { return float(bits >> 8) < probability * 16777216.0; }

void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec4 c = cell(p);
  int target = -1;
  int ideal = int(c.w);
  uint bits = draw(p);
  bool acting = c.z == working && fires(bits);
  if (acting && c.y == selection) {
    ideal = min(ideal, p.x);
    if (ideal < p.x) {
      vec4 other = cell(ivec2(ideal, p.y));
      if (other.z != anchor && other.x > c.x) target = ideal;
      else ++ideal;
    }
  }

  // Canonicalise both bubble directions to a claim from right to left.
  // A successful selection proposal takes priority over a neighbour's push.
  if (target < 0 && p.x > 0 && c.z != anchor) {
    vec4 left = cell(p - dx);
    if (left.x > c.x && left.z != anchor) {
      uint other = draw(p - dx);
      bool push = left.z == working && left.y == bubble && fires(other) && (other & 1u) != 0u;
      bool pull = acting && ((c.y == bubble && (bits & 1u) == 0u)
                          || (c.y == insertRule && sortedLeft(p)));
      if (push || pull) target = p.x - 1;
    }
  }
  proposal = vec2(target, ideal);
}`;

// With blending and depth disabled, the last point at a target wins.
// Vertex order therefore breaks ties in favour of the rightmost claimant.
export const scatter = header + `
uniform sampler2D proposals;
flat out float source;
void main() {
  ivec2 size = textureSize(proposals, 0);
  ivec2 p = ivec2(gl_VertexID % size.x, gl_VertexID / size.x);
  float target = texelFetch(proposals, p, 0).r;
  vec2 uv = (vec2(target, p.y) + 0.5) / vec2(size);
  gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0);
  gl_PointSize = 1.0;
  source = float(p.x);
}`;
export const claim = header + `
flat in float source;
out float winner;
void main() { winner = source; }`;

export const gather = grid + `
uniform sampler2D proposals;
uniform sampler2D claims;
uniform bool scattered;
layout(location=0) out vec4 nextCell;
layout(location=1) out float exchanged;
int incoming(ivec2 p) {
  if (scattered) return int(texelFetch(claims, p, 0).r);
  // Adjacent rules have only one possible claimant.
  if (p.x + 1 >= textureSize(cells, 0).x) return -1;
  return int(texelFetch(proposals, p + dx, 0).r) == p.x ? p.x + 1 : -1;
}
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  int from = incoming(p);
  int to = int(texelFetch(proposals, p, 0).r);
  ivec2 take = p;
  exchanged = 0.0;
  // Accept a winning edge iff its source has no incoming edge. Both
  // endpoints see the same condition, including in a chain of claims.
  if (from >= 0) {
    if (incoming(ivec2(from, p.y)) < 0) take.x = from;
  } else if (to >= 0 && incoming(ivec2(to, p.y)) == p.x) {
    take.x = to;
    exchanged = 1.0;
  }
  nextCell = cell(take);
  nextCell.w = texelFetch(proposals, take, 0).g;
}`;

export const brush = grid + `
uniform vec4 impulse;
layout(location=0) out vec4 nextCell;
layout(location=1) out float exchanged;
void main() {
  nextCell = cell(ivec2(gl_FragCoord.xy));
  vec2 d = gl_FragCoord.xy - impulse.xy;
  if (nextCell.z == working && dot(d,d) <= impulse.z) nextCell.z = impulse.w;
  exchanged = 0.0;
}`;

export const tileSize = 32;
export const tiles = grid + `
uniform sampler2D exchanges;
out vec4 counts;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  p.x *= ${tileSize};
  int end = min(p.x + ${tileSize}, textureSize(cells, 0).x);
  vec4 left = cell(p - (p.x > 0 ? dx : ivec2(0)));
  bool move = false;
  counts = vec4(0.0);
  for (; p.x < end; ++p.x) {
    vec4 c = cell(p);
    counts.z += float(c.z != working);
    counts.w += texelFetch(exchanges, p, 0).r;
    if (c.z == working && c.y == selection && c.w < float(p.x)) move = true;
    if (p.x > 0) {
      counts.x += float(left.x <= c.x);
      counts.y += float(left.y == c.y);
      if (left.x > c.x && left.z != anchor && c.z != anchor) {
        if ((left.z == working && left.y == bubble) ||
            (c.z == working && (c.y == bubble || (c.y == insertRule && sortedLeft(p))))) move = true;
      }
    }
    left = c;
  }
  // A negative damage count flags an available move, including at zero damage.
  if (move) counts.z = -1.0 - counts.z;
}`;

// Two texels per row: pair counts, signed damage and cumulative exchanges,
// then fall, rise, closed episode sum and number of closed episodes.
export const rows = header + `
uniform sampler2D blocks;
uniform sampler2D history;
uniform bool initial;
out vec4 result;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec4 totals = vec4(0.0);
  bool move = false;
  for (int i = 0; i < textureSize(blocks, 0).x; ++i) {
    vec4 part = texelFetch(blocks, ivec2(i, p.y), 0);
    if (part.z < 0.0) {
      move = true;
      part.z = -1.0 - part.z;
    }
    totals += part;
  }
  vec4 old = texelFetch(history, ivec2(0, p.y), 0);
  if (p.x == 0) {
    if (move) totals.z = -1.0 - totals.z;
    totals.w = initial ? 0.0 : totals.w + old.w;
    result = totals;
    return;
  }
  vec4 episode = initial ? vec4(0.0) : texelFetch(history, p, 0);
  float delta = initial ? 0.0 : totals.x - old.x;
  if (delta < 0.0) {
    if (episode.y > 0.0) {
      episode.z += (episode.y - episode.x) / episode.x;
      episode.w += 1.0;
      episode.xy = vec2(0.0);
    }
    episode.x -= delta;
  } else if (episode.x > 0.0) {
    episode.y += delta;
  }
  result = episode;
}`;

export const present = grid + `
uniform int view;
uniform float span;
out float shade;
void main() {
  vec4 c = cell(ivec2(gl_FragCoord.xy));
  float rank = (c.x - 1.0) / span;
  if (view == 2) shade = c.z == working ? 0.1 + 0.3 * rank : (c.z == anchor ? 1.0 : 0.75);
  else if (c.z != working) shade = 0.0;
  else if (view == 1) shade = 0.3 + 0.35 * c.y;
  else shade = 0.2 + 0.8 * rank;
}`;

import { EngineFilter, GLSL_NOISE } from './shared';

const FRAGMENT = /* glsl */ `
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform vec4 uInputSize;
uniform vec4 uOutputFrame;

uniform float uTime;
uniform float uVignette;
uniform float uGrain;
uniform float uSaturation;
uniform float uContrast;
uniform float uAberration;
uniform vec3 uTint;

${GLSL_NOISE}

void main(void) {
  vec2 uv = vTextureCoord * uInputSize.xy / uOutputFrame.zw;
  vec2 d = uv - 0.5;

  vec4 src = texture(uTexture, vTextureCoord);
  if (uAberration > 0.0) {
    vec2 offset = d * uAberration * uInputSize.zw;
    src.r = texture(uTexture, vTextureCoord + offset).r;
    src.b = texture(uTexture, vTextureCoord - offset).b;
  }

  vec3 c = src.a > 0.0 ? src.rgb / src.a : vec3(0.0);
  float luma = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(luma), c, uSaturation);
  c = (c - 0.5) * uContrast + 0.5;
  c *= uTint;

  float vignette = smoothstep(0.82, 0.18, length(d * vec2(1.15, 1.0)));
  c *= mix(1.0, vignette, uVignette);

  float grain = hash12(uv * uOutputFrame.zw + fract(uTime * 7.31) * 311.0) - 0.5;
  c += grain * uGrain;

  finalColor = vec4(clamp(c, 0.0, 1.0) * src.a, src.a);
}
`;

export interface PostFxOptions {
  vignette?: number;
  grain?: number;
  saturation?: number;
  contrast?: number;
  aberration?: number;
  tint?: [number, number, number];
}

/** Один проход пост-обработки на весь кадр: грейдинг, виньетка, зерно, аберрация. */
export class PostFxFilter extends EngineFilter<{
  uTime: { value: number; type: 'f32' };
  uVignette: { value: number; type: 'f32' };
  uGrain: { value: number; type: 'f32' };
  uSaturation: { value: number; type: 'f32' };
  uContrast: { value: number; type: 'f32' };
  uAberration: { value: number; type: 'f32' };
  uTint: { value: Float32Array; type: 'vec3<f32>' };
}> {
  constructor(options: PostFxOptions = {}) {
    super('engine-postfx', FRAGMENT, {
      uTime: { value: 0, type: 'f32' },
      uVignette: { value: options.vignette ?? 0.55, type: 'f32' },
      uGrain: { value: options.grain ?? 0.035, type: 'f32' },
      uSaturation: { value: options.saturation ?? 0.9, type: 'f32' },
      uContrast: { value: options.contrast ?? 1.06, type: 'f32' },
      uAberration: { value: options.aberration ?? 0, type: 'f32' },
      uTint: { value: new Float32Array(options.tint ?? [1, 1, 1]), type: 'vec3<f32>' },
    });
  }

  set time(seconds: number) {
    this.u.uTime = seconds;
  }

  set aberration(pixels: number) {
    this.u.uAberration = pixels;
  }

  set vignette(value: number) {
    this.u.uVignette = value;
  }
}

import { Filter, GlProgram } from 'pixi.js';

/**
 * Стандартный вершинный шейдер фильтров PixiJS v8. Фрагментные шейдеры
 * пишутся на GLSL ES 3.0 (in/out, texture()); `#version 300 es` Pixi
 * добавляет сам. Рендер запрашивается с preference 'webgl' (WebGL2),
 * поэтому WGSL-версии фильтров не нужны.
 */
export const FILTER_VERTEX = /* glsl */ `
in vec2 aPosition;
out vec2 vTextureCoord;

uniform vec4 uInputSize;
uniform vec4 uOutputFrame;
uniform vec4 uOutputTexture;

vec4 filterVertexPosition(void) {
  vec2 position = aPosition * uOutputFrame.zw + uOutputFrame.xy;
  position.x = position.x * (2.0 / uOutputTexture.x) - 1.0;
  position.y = position.y * (2.0 * uOutputTexture.z / uOutputTexture.y) - uOutputTexture.z;
  return vec4(position, 0.0, 1.0);
}

vec2 filterTextureCoord(void) {
  return aPosition * (uOutputFrame.zw * uInputSize.zw);
}

void main(void) {
  gl_Position = filterVertexPosition();
  vTextureCoord = filterTextureCoord();
}
`;

/** Общие функции для фрагментных шейдеров: шум и fbm. */
export const GLSL_NOISE = /* glsl */ `
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), u.x),
             mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x), u.y);
}

float fbm(vec2 p, float octaves) {
  float value = 0.0;
  float amplitude = 0.5;
  for (int i = 0; i < 6; i++) {
    if (float(i) >= octaves) break;
    value += amplitude * valueNoise(p);
    p = p * 2.03 + vec2(17.1, 9.2);
    amplitude *= 0.5;
  }
  return value;
}
`;

export type UniformValue = number | Float32Array;
export interface UniformSpec {
  value: UniformValue;
  type: 'f32' | 'vec2<f32>' | 'vec3<f32>' | 'vec4<f32>';
}

export function rgb(color: number): Float32Array {
  return new Float32Array([((color >> 16) & 255) / 255, ((color >> 8) & 255) / 255, (color & 255) / 255]);
}

/**
 * Базовый класс фильтров движка: одна группа униформ `uniforms`,
 * типизированный доступ через `u`.
 */
export abstract class EngineFilter<U extends Record<string, UniformSpec>> extends Filter {
  constructor(name: string, fragment: string, uniforms: U, padding = 0) {
    super({
      glProgram: GlProgram.from({
        vertex: FILTER_VERTEX,
        fragment,
        name,
        // Shared uniforms must have the same precision in both WebGL2 stages.
        preferredVertexPrecision: 'highp',
        preferredFragmentPrecision: 'highp',
      }),
      resources: { engineUniforms: uniforms },
      padding,
    });
  }

  /** Живые значения униформ: запись сразу уходит в GPU на следующем кадре. */
  protected get u(): { [K in keyof U]: U[K]['value'] } {
    return (this.resources as { engineUniforms: { uniforms: { [K in keyof U]: U[K]['value'] } } })
      .engineUniforms.uniforms;
  }

  protected setColor(name: keyof U, color: number): void {
    const target = this.u[name];
    if (target instanceof Float32Array) target.set(rgb(color));
  }
}

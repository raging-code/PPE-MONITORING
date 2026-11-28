import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { Group } from 'three';

// Loads the jacket once per page (ADR 0078). A missing or broken file rejects with a plain Error; the panel turns that into one quiet line.
export const MODEL_URL = `${import.meta.env.BASE_URL}jacket_model.glb`;
let cached: Promise<Group> | null = null;
export function loadJacket(url: string = MODEL_URL): Promise<Group> {
  if (!cached) cached = new GLTFLoader().loadAsync(url).then((g) => g.scene, (e: unknown) => { cached = null; throw e instanceof Error ? e : new Error('model failed to load'); });
  return cached;
}

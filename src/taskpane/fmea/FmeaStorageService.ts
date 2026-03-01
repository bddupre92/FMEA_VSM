/**
 * FmeaStorageService — Handles FMEA project persistence via localStorage.
 *
 * Mirrors the VsmStorageService pattern:
 *   - Each project stored as JSON under key `fmea_project_{id}`
 *   - A project index at key `fmea_project_index` tracks all saved projects
 *   - Throws on quota errors (not silent) for GMP data safety
 */

import { FmeaProject } from "./types";

const INDEX_KEY = "fmea_project_index";
const PROJECT_PREFIX = "fmea_project_";

export interface FmeaProjectIndexEntry {
  id: string;
  name: string;
  updatedAt: string;
  itemCount: number;
}

export class FmeaStorageService {
  /** Save a project to localStorage (creates or updates). Throws on quota error. */
  static saveProject(project: FmeaProject): void {
    const key = PROJECT_PREFIX + project.id;
    const json = JSON.stringify(project);
    localStorage.setItem(key, json); // throws DOMException on quota

    // Update the index
    const index = FmeaStorageService.listProjects();
    const entry: FmeaProjectIndexEntry = {
      id: project.id,
      name: project.name,
      updatedAt: new Date().toISOString(),
      itemCount: project.items.length,
    };

    const existing = index.findIndex((e) => e.id === project.id);
    if (existing >= 0) {
      index[existing] = entry;
    } else {
      index.push(entry);
    }

    localStorage.setItem(INDEX_KEY, JSON.stringify(index));
  }

  /** Load a project from localStorage by ID. */
  static loadProject(id: string): FmeaProject | null {
    try {
      const key = PROJECT_PREFIX + id;
      const json = localStorage.getItem(key);
      if (!json) return null;
      return JSON.parse(json) as FmeaProject;
    } catch (err) {
      console.warn("FmeaStorageService: failed to load project", err);
      return null;
    }
  }

  /** List all saved FMEA projects (from the index). */
  static listProjects(): FmeaProjectIndexEntry[] {
    try {
      const json = localStorage.getItem(INDEX_KEY);
      if (!json) return [];
      return JSON.parse(json) as FmeaProjectIndexEntry[];
    } catch {
      return [];
    }
  }

  /** Delete a project from localStorage and the index. */
  static deleteProject(id: string): void {
    try {
      localStorage.removeItem(PROJECT_PREFIX + id);
      const index = FmeaStorageService.listProjects().filter((e) => e.id !== id);
      localStorage.setItem(INDEX_KEY, JSON.stringify(index));
    } catch (err) {
      console.warn("FmeaStorageService: failed to delete project", err);
    }
  }
}

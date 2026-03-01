/**
 * VsmStorageService — Handles VSM project persistence via localStorage.
 *
 * Supports saving, loading, listing, and deleting multiple projects.
 * Each project is stored as a JSON string under key `vsm_project_{id}`.
 * A project index at key `vsm_project_index` tracks all saved projects.
 */

import { VsmProject } from "./types";

const INDEX_KEY = "vsm_project_index";
const PROJECT_PREFIX = "vsm_project_";

export interface ProjectIndexEntry {
  id: string;
  name: string;
  updatedAt: string;
  centerCount: number;
}

export class VsmStorageService {
  /** Save a project to localStorage (creates or updates). */
  static saveProject(project: VsmProject): void {
    try {
      const key = PROJECT_PREFIX + project.id;
      const json = JSON.stringify(project);
      localStorage.setItem(key, json);

      // Update the index
      const index = VsmStorageService.listProjects();
      const entry: ProjectIndexEntry = {
        id: project.id,
        name: project.name,
        updatedAt: new Date().toISOString(),
        centerCount: project.centers.length,
      };

      const existing = index.findIndex((e) => e.id === project.id);
      if (existing >= 0) {
        index[existing] = entry;
      } else {
        index.push(entry);
      }

      localStorage.setItem(INDEX_KEY, JSON.stringify(index));
    } catch (err) {
      console.warn("VsmStorageService: failed to save project", err);
    }
  }

  /** Load a project from localStorage by ID. */
  static loadProject(id: string): VsmProject | null {
    try {
      const key = PROJECT_PREFIX + id;
      const json = localStorage.getItem(key);
      if (!json) return null;
      return JSON.parse(json) as VsmProject;
    } catch (err) {
      console.warn("VsmStorageService: failed to load project", err);
      return null;
    }
  }

  /** List all saved projects (from the index). */
  static listProjects(): ProjectIndexEntry[] {
    try {
      const json = localStorage.getItem(INDEX_KEY);
      if (!json) return [];
      return JSON.parse(json) as ProjectIndexEntry[];
    } catch {
      return [];
    }
  }

  /** Delete a project from localStorage and the index. */
  static deleteProject(id: string): void {
    try {
      localStorage.removeItem(PROJECT_PREFIX + id);

      const index = VsmStorageService.listProjects().filter((e) => e.id !== id);
      localStorage.setItem(INDEX_KEY, JSON.stringify(index));
    } catch (err) {
      console.warn("VsmStorageService: failed to delete project", err);
    }
  }

  /** Export a project as a JSON string. */
  static exportProject(project: VsmProject): string {
    return JSON.stringify(project, null, 2);
  }

  /** Import a project from a JSON string. Returns null if invalid. */
  static importProject(json: string): VsmProject | null {
    try {
      const project = JSON.parse(json) as VsmProject;
      // Basic validation
      if (!project.id || !project.name || !Array.isArray(project.centers)) {
        return null;
      }
      return project;
    } catch {
      return null;
    }
  }
}

/** 16×16 bundled emblem PNGs per clade — safe data URLs only. */
export const CLADE_ICON: Record<string, string> = {
  animalia:
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAALUlEQVRBeNpjEBGRIQkx0F3DszolNIRPA6ZqTD0MBFWj6RnhGkgOVnIibnAkPgDur7KxmsODygAAAABJRU5ErkJggg==',
  plants:
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAHklEQVRBeNpjEBGRIQkx0FGD+roEPGhUw/DRMGgSHwA9lKIl6qwobwAAAABJRU5ErkJggg==',
  fungi:
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAARUlEQVRBeNpjEBGRIQkxUEfD7MhtQESsBohqXHoY8KjGqocBv2pMPQwEVaPpYSBGNbIecjWQ7CRyPE1OsJITceQkDSqnVgAFOLl5CL20HQAAAABJRU5ErkJggg==',
  bacteria:
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAALUlEQVRBeNpjEBGRIQkx0F2DyYzbaAifBkzVmHoYCKpG0zPCNZAcrORE3OBIfADRpr4JZYgp1QAAAABJRU5ErkJggg==',
  archaea:
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAALUlEQVRBeNpjEBGRIQkx0F2D2IJWNIRPA6ZqTD0MBFWj6RnhGkgOVnIibnAkPgAInpjphVAyrwAAAABJRU5ErkJggg==',
  eukarya:
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAHklEQVRBeNpjkJEQIAkx0FHDxyP8eNCohuGjYdAkPgBGOtoBY2H/xAAAAABJRU5ErkJggg==',
  root:
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAALUlEQVRBeNpjEBGRIQkx0F3D1KXL0BA+DZiqMfUwEFSNpmeEayA5WMmJuMGR+AAHx9GhEAyLzAAAAABJRU5ErkJggg==',
}

export function cladeColor(clade: string): string {
  switch (clade) {
    case 'animalia':
      return '#e67e22'
    case 'plants':
      return '#27ae60'
    case 'fungi':
      return '#9b59b6'
    case 'bacteria':
      return '#3498db'
    case 'archaea':
      return '#16a085'
    case 'eukarya':
      return '#f1c40f'
    default:
      return '#95a5a6'
  }
}
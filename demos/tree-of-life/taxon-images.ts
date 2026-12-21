/** Tiny bundled PNGs (1×1) tinted per clade — safe data URLs only. */
export const CLADE_ICON: Record<string, string> = {
  animalia: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==',
  plants: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  fungi: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  bacteria: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChAI9jU77yQAAAABJRU5ErkJggg==',
  archaea: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/x8AAwMCAO+X2ZkAAAAASUVORK5CYII=',
  eukarya: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/4+hHgAHggJ/PxZ8JQAAAABJRU5ErkJggg==',
  root: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==',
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
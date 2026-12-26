type Position = { x: number; y: number; z: number };
type Located = { cityId: string; position: Position; partition?: string };
// Numeric axes avoid allocating a string for every empty cell of every sweep.
type Columns<T> = Map<number, Map<number, Map<number, T[]>>>;
/** Conservative broad phase only. The existing swept impact test remains authoritative. */
export class CombatSpatialIndex<T extends Located> {
  private readonly cities = new Map<string, Map<string, Columns<T>>>();
  constructor(private readonly cellSize = 512) {}
  rebuild(values: Iterable<T>): void {
    this.cities.clear();
    for (const value of values) {
      let partitions = this.cities.get(value.cityId);
      if (!partitions) { partitions = new Map(); this.cities.set(value.cityId, partitions); }
      const partition = value.partition ?? "";
      let cells = partitions.get(partition);
      if (!cells) { cells = new Map(); partitions.set(partition, cells); }
      const p = value.position;
      const x = Math.floor(p.x / this.cellSize), y = Math.floor(p.y / this.cellSize), z = Math.floor(p.z / this.cellSize);
      let column = cells.get(x);
      if (!column) { column = new Map(); cells.set(x, column); }
      let row = column.get(y);
      if (!row) { row = new Map(); column.set(y, row); }
      const bucket = row.get(z);
      if (bucket) bucket.push(value); else row.set(z, [value]);
    }
  }
  query(city: string, start: Position, end: Position, padding: number, out: T[], partition = ""): void {
    out.length = 0;
    const cells = this.cities.get(city)?.get(partition); if (!cells) return;
    const minX=Math.floor((Math.min(start.x,end.x)-padding)/this.cellSize),maxX=Math.floor((Math.max(start.x,end.x)+padding)/this.cellSize);
    const minY=Math.floor((Math.min(start.y,end.y)-padding)/this.cellSize),maxY=Math.floor((Math.max(start.y,end.y)+padding)/this.cellSize);
    const minZ=Math.floor((Math.min(start.z,end.z)-padding)/this.cellSize),maxZ=Math.floor((Math.max(start.z,end.z)+padding)/this.cellSize);
    // Keep the original x/y/z order, including ties between simultaneous hits.
    for (let x = minX; x <= maxX; x++) {
      const column = cells.get(x);
      if (!column) continue;
      for (let y = minY; y <= maxY; y++) {
        const row = column.get(y);
        if (!row) continue;
        for (let z = minZ; z <= maxZ; z++) {
          const bucket = row.get(z);
          if (bucket) for (const value of bucket) out.push(value);
        }
      }
    }
  }
}

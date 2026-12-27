/** The size of the part of an STL file that comes before its triangles, and of each triangle, in bytes. */
const [HEADER, TRIANGLE] = [84, 50];

/** Reads the corners of each triangle in a binary STL file, and turns them from having z point up to having y point up, as in the game. */
export function readStl(file: Uint8Array): Float32Array {
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  const count = file.length < HEADER ? 0 : view.getUint32(HEADER - 4, true);
  if (!count || file.length !== HEADER + count * TRIANGLE) throw new Error('This is not a complete binary STL file');
  const corners = new Float32Array(count * 9);
  for (let corner = 0; corner < count * 3; corner++) {
    // Each triangle begins with a normal, which its corners already imply, so skip those 12 bytes.
    const at = HEADER + Math.floor(corner / 3) * TRIANGLE + 12 + corner % 3 * 12;
    const [x, y, z] = [0, 4, 8].map(offset => view.getFloat32(at + offset, true));
    corners.set([x, z, -y], corner * 3);
  }
  return corners;
}

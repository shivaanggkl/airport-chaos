import WebSocket from 'ws';

const softLimit = 512 * 1024;
const hardLimit = 4 * softLimit;

// Only periodic transforms have a guaranteed subsequent snapshot. Leave room
// for reliable events. A stalled peer must resync from the authoritative welcome
// rather than silently miss an outcome or accumulate an unbounded write queue.
export function deliverFrame(socket: WebSocket, encoded: string, type: string): boolean {
  if (socket.readyState !== WebSocket.OPEN) return false;
  if (socket.bufferedAmount > hardLimit) {
    socket.terminate();
    return false;
  }
  if (type === 'state' && socket.bufferedAmount > softLimit) return false;
  socket.send(encoded);
  return true;
}

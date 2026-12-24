// Spotify Client ID를 넣지 않았을 때 Spotify 자리에 두는 빈 플레이어. YouTube Music만 쓰는 사람에게 가짜 곡과 가짜 계정을 보여 주지 않는다
const { EventEmitter } = require('node:events');
const { MockPlayer } = require('./mock');

const EMPTY = ['playlists', 'playlistTracks', 'nextTracks', 'upNext', 'recent'];

class NoSpotify extends EventEmitter {
  constructor() { super(); this.demo = false; }
  state() {
    return { status: 'off', demo: false, track: null, playing: false, progressMs: 0, at: Date.now(), user: null,
      shuffle: false, smart: false, repeat: 'off', volume: 0, muted: false, liked: false, context: { listId: null } };
  }
}
for (const c of MockPlayer.COMMANDS) NoSpotify.prototype[c] = EMPTY.includes(c) ? () => [] : () => { throw new Error('!Spotify Client ID를 넣으면 쓸 수 있어요'); };
module.exports = { NoSpotify };

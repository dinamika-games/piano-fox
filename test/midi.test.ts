// A digital piano on a cable: what it sends, made up as real ones do it. No real one was tried.

import { describe, expect, it } from "vitest";
import { PageClock } from "../src/input/clock.ts";
import { type MidiAccess, MidiKeys, type MidiPort } from "../src/input/midi.ts";
import { forgetMidi, loadMidi, MIDI_STORAGE_KEY, saveMidi } from "../src/input/midistore.ts";
import type { Played } from "../src/input/played.ts";
import { DELAY_AT_START, Timekeeper } from "../src/judge/timekeeper.ts";
import { wayOf } from "../src/judge/timing.ts";

type Port = { -readonly [Name in keyof MidiPort]: MidiPort[Name] } & { opened: number };
function port(name: string | null, state: MIDIPortDeviceState = "connected"): Port {
  const one: Port = {
    id: `id of ${name}`, name, state, connection: "closed", onmidimessage: null, opened: 0,
    open: async () => {
      one.opened++;
      one.connection = "open";
      return one as unknown as MIDIPort;
    },
  };
  return one;
}
const send = (to: Port, data: number[], timeStamp = 0) => to.onmidimessage?.call(to as unknown as MIDIInput, { data: Uint8Array.from(data), timeStamp } as MIDIMessageEvent);

function connect(ports: Port[], shift = 0) {
  const access: MidiAccess = { inputs: { values: () => ports }, onstatechange: null };
  const played: Played[] = [];
  const names: string[] = [];
  let changes = 0;
  const midi = new MidiKeys(access, (timeStamp) => timeStamp / 1000, { onPlayed: (one, name) => (played.push(one), names.push(name)), onChange: () => changes++ }, shift);
  return { midi, played, names, access, change: () => (access.onstatechange as (() => void) | null)?.(), get changes() { return changes; } };
}
const keysOf = (played: readonly Played[]) => played.map(({ what }) => what);

describe("MidiKeys", () => {
  it("tells a strike with its own time, whenever it arrives", () => {
    const piano = port("Piano");
    const { played, names } = connect([piano]);
    send(piano, [0x90, 60, 64], 1234.5);
    expect(played).toEqual([{ what: 60, seconds: 1.2345, certainty: 1, source: "midi" }]);
    expect(names).toEqual(["Piano"]);
  });

  it("takes neither the end of a tone, nor clock, active sensing, pedals and drums for a strike", () => {
    const piano = port("Piano");
    const { played } = connect([piano]);
    for (const data of [[0x90, 60, 0], [0x80, 60, 64], [0xf8], [0xfe], [0xb0, 64, 127], [0xe0, 0, 64], [0xc0, 5], [0xa0, 60, 50], [0xd0, 50], [0x99, 38, 100], [0xf0, 0x7e, 0xf7], [], [0x90]]) send(piano, data);
    piano.onmidimessage?.call(piano as unknown as MIDIInput, { data: null, timeStamp: 0 } as MIDIMessageEvent);
    expect(played).toEqual([]);
  });

  it("hears all channels, and a chord as its keys", () => {
    const piano = port("Piano");
    const { played } = connect([piano]);
    [60, 64, 67].forEach((key, i) => send(piano, [0x90 + i, key, 1], 100 + i));
    expect(keysOf(played)).toEqual([60, 64, 67]);
  });

  it("tells a strike once which comes on two channels or over two connections, but each of a quick repetition", () => {
    const [usb, other] = [port("Piano"), port("Interface")];
    const { played } = connect([usb, other]);
    send(usb, [0x90, 60, 64], 1000);
    send(usb, [0x91, 60, 64], 1000);
    send(other, [0x90, 60, 64], 1004);
    expect(played).toHaveLength(1);
    for (const at of [1080, 1160, 1240]) send(usb, [0x90, 60, 64], at);
    expect(played).toHaveLength(4);
  });

  it("takes out the octave by which the piano is set too high", () => {
    const piano = port("Piano");
    const { played } = connect([piano], 12);
    send(piano, [0x90, 72, 64]);
    expect(keysOf(played)).toEqual([60]);
  });

  it("hears a piano which is switched on later, unplugged, and back again", () => {
    const ports = [port("Midi Through Port-0")];
    const one = connect(ports);
    expect([one.midi.names, ports[0].onmidimessage]).toEqual([[], null]);
    const piano = port("Piano");
    ports.push(piano);
    one.change();
    expect([one.midi.names, one.changes, piano.opened]).toEqual([["Piano"], 1, 1]);
    send(piano, [0x90, 60, 64], 1000);
    piano.state = "disconnected";
    piano.connection = "pending";
    one.change();
    expect(one.midi.names).toEqual([]);
    // Some browsers open the same one again, others bring a new one.
    piano.state = "connected";
    piano.connection = "closed";
    one.change();
    expect([one.midi.names, piano.opened]).toEqual([["Piano"], 2]);
    send(piano, [0x90, 62, 64], 2000);
    ports[1] = port("Piano");
    one.change();
    send(ports[1], [0x90, 64, 64], 3000);
    expect(keysOf(one.played)).toEqual([60, 62, 64]);
  });

  it("does not take the piano away from the next game", () => {
    const piano = port(null);
    const first = connect([piano]);
    const second = connect([piano]);
    first.midi.stop();
    send(piano, [0x90, 60, 64]);
    expect([first.played.length, second.played.length, second.midi.names]).toEqual([0, 1, ["id of null"]]);
    second.midi.stop();
    expect(piano.onmidimessage).toBeNull();
  });
});

describe("the time of a digital piano", () => {
  it("is on the clock of the sound, as that of the keys", () => {
    let now = 5000;
    const clock = new PageClock(() => now);
    clock.follow({ currentTime: 1, state: "running" });
    now = 5040;
    expect(clock.secondsAt(5010)).toBeCloseTo(1.01, 2);
  });

  it("has a delay of its own, whatever was learnt of the microphone, and the other way round", () => {
    expect([wayOf({ source: "midi", what: 60 }), wayOf({ source: "midi", what: "clap" })]).toEqual(["midi", "midi"]);
    const strikes = (way: "piano" | "midi", late: number) => Array.from({ length: 8 }, (_, i) => ({ result: "right" as const, note: undefined, seconds: i, played: [], strike: { way, due: i, late, beat: 1, room: 1 } }));
    const byEar = new Timekeeper();
    byEar.setDevice({ microphone: 0.3, output: 0.05 });
    byEar.learn({ verdicts: strikes("piano", 0.4), mistakes: [] });
    // Only the loudspeaker, which the child follows in both cases, is taken out.
    expect(byEar.delayOf("midi")).toBeCloseTo(0.05);
    const byCable = new Timekeeper();
    for (let i = 0; i < 3; i++) byCable.learn({ verdicts: strikes("midi", 0.1), mistakes: [] });
    expect(byCable.delayOf("midi")).toBeCloseTo(0.1);
    expect(byCable.delayOf("piano")).toBe(DELAY_AT_START.piano);
  });
});

describe("which digital piano it is", () => {
  it("is kept, until the microphone is chosen, and nothing broken is believed", () => {
    const all = new Map<string, string>();
    const storage = { getItem: (key: string) => all.get(key) ?? null, setItem: (key: string, value: string) => void all.set(key, value), removeItem: (key: string) => void all.delete(key) };
    expect(loadMidi(storage)).toBeUndefined();
    saveMidi(storage, { name: "Piano", shift: -12 });
    expect(loadMidi(storage)).toEqual({ name: "Piano", shift: -12 });
    forgetMidi(storage);
    expect(loadMidi(storage)).toBeUndefined();
    for (const broken of ["", "null", "[]", '{"version":2,"name":"a","shift":0}', '{"version":1,"name":1,"shift":0}', '{"version":1,"name":"a","shift":0.5}', '{"version":1,"name":"a","shift":999}']) {
      all.set(MIDI_STORAGE_KEY, broken);
      expect(loadMidi(storage), broken).toBeUndefined();
    }
  });
});

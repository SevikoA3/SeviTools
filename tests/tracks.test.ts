import { describe, it, expect } from 'vitest';
import { createProject, makeClip, appendClips, addTrack, editTrack, editClip, normalizeTracks, tracksFor, mixBlock, splitClip, unlinkClip, historyPush, historyUndo, historyRedo, type Project } from '../src/core/project';
import { visualClips } from '../src/core/render';
import { originalExport } from '../src/core/export-settings';

describe('real timeline tracks', () => {
  it('imports linked media into free matching tracks; split stays in the same track', () => {
    const v = {...makeClip('s','video',10),id:'v',link:'pair'}, a={...makeClip('s','audio',10),id:'a',link:'pair'};
    let p=appendClips(createProject('video'),[v,a]);
    expect(p.clips.map(c=>c.track)).toEqual([1,1]);
    p=appendClips(p,[{...v,id:'v2',link:'pair2'},{...a,id:'a2',link:'pair2'}]);
    expect(p.clips.map(c=>c.track)).toEqual([1,1,2,2]);
    const split=splitClip(p,'v',5);
    expect(split.clips.filter(c=>c.assetId==='s').map(c=>c.track)).toEqual([1,1,1,1,2,2]);
    expect(tracksFor(split).filter(t=>t.kind==='audio').map(t=>t.number)).toEqual([1,2]);
  });
  it('moves linked tracks by the same number delta and clamps the whole pair at A1/V1', () => {
    const v={...makeClip('s','video',10),id:'v',link:'g',track:2}, a={...makeClip('s','audio',10),id:'a',link:'g',track:1};
    const p={...createProject('video'),clips:[v,a]};
    const moved=editClip(p,'v',{track:3,start:5});
    expect(moved.clips.map(c=>[c.track,c.start])).toEqual([[3,5],[2,5]]);
    expect(tracksFor(moved).filter(t=>t.kind==='video').map(t=>t.number)).toEqual([1,2,3]);
    expect(editClip(moved,'v',{track:1}).clips.map(c=>c.track)).toEqual([2,1]);
    const free=editClip(unlinkClip(moved,'v'),'a',{track:4});
    expect(free.clips.map(c=>c.track)).toEqual([3,4]);
    expect(p.clips.map(c=>c.track)).toEqual([2,1]);
  });
  it('adds empty tracks, preserves mixer settings and undoes a drag plus auto-created tracks in one step', () => {
    let p=addTrack(createProject('audio'),'audio');
    expect(tracksFor(p).map(t=>[t.kind,t.number])).toEqual([['audio',1],['audio',2]]);
    p=appendClips(p,[{...makeClip('s','audio',10),id:'a'}]);
    p=editTrack(p,'audio',1,{gain:.5,muted:true});
    const next=editClip(p,'a',{track:3,start:5});
    const h=historyPush({past:[],present:p,future:[]},next);
    expect(historyUndo(h).present).toEqual(p);
    expect(historyRedo(historyUndo(h)).present).toEqual(next);
    expect(tracksFor(next).find(t=>t.number===1)).toMatchObject({gain:.5,muted:true});
  });
  it('restores legacy per-clip rows without changing source timing or existing track mixer settings', () => {
    const p={...createProject('video'),tracks:undefined,clips:[{...makeClip('s','video',10),id:'v'},{...makeClip('s','audio',10),id:'a'}, {...makeClip('t','audio',3),id:'voice',start:5}]};
    const migrated=normalizeTracks(p);
    expect(migrated.clips.map(c=>[c.id,c.track,c.start])).toEqual([['v',1,0],['a',1,0],['voice',2,5]]);
    expect(normalizeTracks(editTrack(migrated,'audio',2,{gain:.25})).tracks).toContainEqual(expect.objectContaining({kind:'audio',number:2,gain:.25}));
  });
  it('applies track gain and mute after clip gain/fade in shared preview/export mixing', () => {
    const clips=[{...makeClip('a','audio',2),track:1,gain:.5},{...makeClip('b','audio',2),track:2}];
    const pcm={a:{rate:4,channels:[new Float32Array(8).fill(.8)]},b:{rate:4,channels:[new Float32Array(8).fill(.2)]}};
    let p:Project={...createProject('audio'),clips};
    p=editTrack(p,'audio',1,{gain:.5});
    expect(Array.from(mixBlock(p.clips,pcm,0,2,4,1,p.tracks))).toEqual([expect.closeTo(.4,6),expect.closeTo(.4,6)]);
    p=editTrack(p,'audio',2,{muted:true});
    expect(Array.from(mixBlock(p.clips,pcm,0,2,4,1,p.tracks))).toEqual([expect.closeTo(.2,6),expect.closeTo(.2,6)]);
    p=editTrack(p,'audio',1,{muted:true});
    expect(Array.from(mixBlock(p.clips,pcm,0,2,4,1,p.tracks))).toEqual([0,0]);
  });
  it('composites higher video tracks last, and excludes disabled tracks from pixels', () => {
    const p={...createProject('video'),clips:[{...makeClip('top','video',5),track:3},{...makeClip('bottom','video',5),track:1}]};
    expect(visualClips(p,1).map(c=>c.assetId)).toEqual(['bottom','top']);
    expect(visualClips(editTrack(p,'video',3,{muted:true}),1).map(c=>c.assetId)).toEqual(['bottom']);
  });
  it('cannot byte-copy source media when its track gain or mute changed', () => {
    const asset={id:'s',name:'s.mp4',kind:'video' as const,file:new File([],'s.mp4',{type:'video/mp4'}),width:320,height:180,duration:5,hasAudio:true,videoBitrate:4000000};
    const p={...createProject('video'),width:320,height:180,clips:[makeClip('s','video',5,320,180),makeClip('s','audio',5)]};
    expect(originalExport(p,[asset],'mp4',4000000,1)).toBe(asset);
    expect(originalExport(editTrack(p,'audio',1,{gain:.5}),[asset],'mp4',4000000,1)).toBeUndefined();
    expect(originalExport(editTrack(p,'video',1,{muted:true}),[asset],'mp4',4000000,1)).toBeUndefined();
  });
});

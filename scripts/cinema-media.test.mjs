import test from 'node:test';
import assert from 'node:assert/strict';
import {cinemaMedia, trailer, exactTitle, fetchCinemaMedia} from '../cinema-media.mjs';

test('Cinéma · identification stricte par titre original ou traduit et année',()=>{
  const results=[{id:12,title:'Léon',original_title:'The Professional',release_date:'1994-09-14'}];
  assert.equal(exactTitle({title:'leon',year:1994},results),12);
  assert.equal(exactTitle({title:'The Professional'},results),12);
  assert.equal(exactTitle({title:'leon',year:2013},results),null);
  assert.equal(exactTitle({title:'Léon'},[...results,...results]),null);
});
test('Cinéma · une bande-annonce officielle VF est prioritaire, aucune URL arbitraire',()=>{
  const v={key:'abcdefghijk',type:'Trailer',site:'YouTube',iso_639_1:'en',official:true};
  assert.equal(trailer([v,{...v,iso_639_1:'fr',key:'zyxwvutsrqp'}]).key,'zyxwvutsrqp');
  assert.equal(trailer([{...v,key:'abc/defghij'},{...v,site:'Other'},{...v,type:'Clip'}]),null);
  assert.equal(trailer([{...v,type:'Teaser'}]).teaser,true);
});
test('Cinéma · le casting des séries utilise le rôle majoritaire et le casting des films le personnage',()=>{
  const person={id:1,name:'Camille',character:'Film',roles:[{character:'B',episode_count:1},{character:'A',episode_count:10}]};
  const credits={cast:[person,person],crew:[{name:'Alex',job:'Director'}]};
  const tv=cinemaMedia({id:42,aggregate_credits:credits,created_by:[{name:'Sam'}]},'tv');
  assert.equal(tv.cast.length,1);assert.equal(tv.cast[0].role,'A');assert.deepEqual(tv.makers,['Sam']);
  const movie=cinemaMedia({id:2,credits},'movie');
  assert.equal(movie.cast[0].role,'Film');assert.deepEqual(movie.makers,['Alex']);
});
test('Cinéma · plateformes françaises par mode, aucun mélange de pays',()=>{
  const service={provider_name:'VOD',provider_id:2,logo_path:'/logo.png'};
  const data=cinemaMedia({id:22,'watch/providers':{results:{FR:{rent:[service,service],buy:[service]},US:{free:[service]}}}},'movie');
  assert.equal(data.providers.rent.length,1);assert.equal(data.providers.buy[0].name,'VOD');
  assert.equal(data.providers.free,undefined);assert.equal(data.watch,'https://www.themoviedb.org/movie/22/watch?locale=FR');
  assert.deepEqual(cinemaMedia({id:1},'tv').providers,{});
});
test('Cinéma · absence de configuration et paramètres invalides',async()=>{
  await assert.rejects(fetchCinemaMedia({type:'film',id:111},''),{reason:'configuration'});
  await assert.rejects(fetchCinemaMedia({type:'series',id:'bad'},'test'),{reason:'invalid'});
});
test('Cinéma · recherche, requête partagée, cache et repli anglais',async t=>{
  const seen=[];
  t.mock.method(globalThis,'fetch',async url=>{
    const route=new URL(url).pathname;seen.push(route);
    return Response.json(route==='/3/search/movie'?{results:[{id:456,title:'Exemple'}]}:
      route.endsWith('/videos')?{results:[{site:'YouTube',key:'abcdef12345',type:'Trailer'}]}:{id:456});
  });
  const read=()=>fetchCinemaMedia({type:'film',title:'Exemple'},'test');
  const [a,b]=await Promise.all([read(),read()]);
  assert.equal(a,b);assert.equal(await read(),a);assert.equal(a.trailer.key,'abcdef12345');
  assert.deepEqual(seen,['/3/search/movie','/3/movie/456','/3/movie/456/videos']);
});

import {fetchSeason} from '../cinema-media.mjs';
import {episodeState,seenLookup,markEpisode} from '../cinema-progress.js';
import {updateWatchedItem} from '../discord-viewing.mjs';
const guide={ended:true,seasonList:[{number:1,count:3},{number:2,count:2},{number:0,count:1}]};
const mark=(x,s,e,value)=>markEpisode(x,episodeState(x,guide),s,e,value,1730000000000);
const sees=x=>seenLookup(x,episodeState(x,guide));
const fresh={type:'series',status:'watchlist'};

test('Séries · images, authentification, langue de secours, tri et requêtes partagées',async t=>{
  const requests=[];
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    requests.push(url);
    assert.equal(options.headers.Authorization,'Bearer test');
    const fr=new URL(url).searchParams.get('language')==='fr-FR';
    return Response.json({season_number:0,episodes:[
      {id:2,episode_number:2,name:'B',overview:'Résumé',still_path:'https://example.com/image.jpg'},
      {id:1,episode_number:1,name:'A',overview:fr?'':'English',still_path:'/a.jpg'},
      {id:3,episode_number:3,show_id:99}
    ]});
  });
  const read=()=>fetchSeason(17,0,'test');
  const [a,b]=await Promise.all([read(),read()]);
  assert.equal(a,b);assert.equal(await read(),a);
  assert.deepEqual(a.episodes.map(x=>[x.title,x.picture,x.overview,x.english]),[['A','/a.jpg','English',true],['B',null,'Résumé',false]]);
  assert.equal(requests.length,2);
  assert.equal(new URL(requests[0]).pathname,'/3/tv/17/season/0');
  await assert.rejects(fetchSeason(17,-1,'test'),{reason:'invalid'});
  await assert.rejects(fetchSeason(17,1,''),{reason:'configuration'});
});
test('Séries · les saisons et hors-série sont triés, les films restent indépendants',()=>{
  const data={status:'Ended',seasons:[0,2,1,-1].map(n=>({season_number:n,episode_count:3}))};
  assert.deepEqual(cinemaMedia(data,'tv').seasonList.map(x=>x.number),[1,2,0]);
  assert.equal(cinemaMedia(data,'movie').seasonList,undefined);
});
test('Séries · reprise existante sans fabriquer de dates ou inclure les spéciaux',()=>{
  const old={...fresh,status:'watching',season:1,episode:null};
  assert.ok(sees(old)(1,3));assert.ok(!sees(old)(0,1));assert.ok(!sees(old)(2,1));
  assert.ok(sees({...old,season:null,episode:2})(1,2));
  const gap=mark(old,1,2,false);
  assert.equal(gap.episode,1);assert.ok(sees(gap)(1,3));
  assert.equal(mark(gap,1,2,true).episodeHistory.length,0);
  assert.ok(!old.episodeState);
});
test('Séries · ordre libre, doublons et progression continue',()=>{
  let x=mark(fresh,1,3,true);
  assert.equal(x.status,'watching');assert.equal(x.episode,null);
  assert.equal(mark(x,1,3,true),x);
  x=mark(x,1,1,true);assert.equal(x.episode,1);
  x=mark(x,1,2,true);assert.equal(x.episode,3);
  assert.deepEqual(x.episodeHistory.map(h=>h.e),[3,1,2]);
  assert.equal(mark(mark(fresh,1,1,true),1,1,false).status,'watchlist');
});
test('Séries · une correction restitue la date ancienne, le journal et les autres cases',()=>{
  const x={...fresh,status:'watched',watchedAt:'2024-01-03',watchedDates:['2024-01-03'],episodeHistory:[{s:1,e:2,at:10}]};
  const undone=mark(x,1,2,false);
  assert.equal(undone.status,'watching');assert.equal(undone.episodeHistory.length,0);
  assert.ok(sees(undone)(2,2));
  const restored=mark(undone,1,2,true);
  assert.equal(restored.status,'watched');assert.deepEqual(restored.episodeHistory,x.episodeHistory);
  assert.deepEqual(restored.watchedDates,x.watchedDates);
});
test('Séries · détection et hors-série ne sautent pas de trou, fin automatique seulement si terminée',()=>{
  const x=mark({...fresh,status:'watching',season:1,episode:null},0,1,true);
  assert.equal(x.season,1);assert.equal(x.episode,null);assert.ok(sees(x)(0,1));
  const automatic=updateWatchedItem(x,{season:2,episode:2},true,Date.now());
  assert.equal(automatic.season,1);
  const end=mark(automatic,2,1,true);
  assert.equal(end.status,'watched');assert.ok(end.watchedAt);
  assert.equal(markEpisode(automatic,{...automatic.episodeState,ended:false},2,1,true).status,'watching');
});

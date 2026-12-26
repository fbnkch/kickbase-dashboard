'use strict';
const DraftEngine = (() => {
  function create({names, rounds, budget, clubLimit, order}) {
    if (!Array.isArray(names) || names.length<1 || names.length>12 ||
        names.some(name=>typeof name!=='string' || !name.trim()))
      throw new Error('1 bis 12 gültige Managernamen angeben.');
    const cleanNames=names.map(name=>name.trim());
    if (new Set(cleanNames).size!==names.length) throw new Error('Managernamen müssen eindeutig sein.');
    if (!Number.isInteger(rounds) || rounds<1 || rounds>11) throw new Error('1 bis 11 Runden angeben.');
    if (!Number.isSafeInteger(budget) || budget<0) throw new Error('Ungültiges Budget.');
    if (!Number.isInteger(clubLimit) || clubLimit<0 || clubLimit>11) throw new Error('Ungültiges Vereinslimit.');
    const draftOrder=order===undefined ? names.map((_,i)=>i) : order;
    if (!Array.isArray(draftOrder) || draftOrder.length!==names.length ||
        new Set(draftOrder).size!==names.length ||
        draftOrder.some(i=>!Number.isInteger(i) || i<0 || i>=names.length))
      throw new Error('Ungültige Draft-Reihenfolge.');
    return {names:cleanNames, rounds, budget, clubLimit, order:[...draftOrder], picks:[]};
  }

  function turn(state) {
    const n=state.names.length, round=Math.floor(state.picks.length/n);
    if (round>=state.rounds) return null;
    const offset=state.picks.length%n;
    return state.order[round%2 ? n-1-offset : offset];
  }

  function roster(state, manager) {
    return state.picks.filter(p=>p.manager===manager && p.slug!==null);
  }

  function reason(state, player) {
    const manager=turn(state);
    if (manager===null) return 'Draft beendet.';
    if (!player || typeof player.slug!=='string' || !player.slug.trim() ||
        typeof player.club!=='string' || !player.club.trim()) return 'Ungültiger Spieler.';
    if (state.picks.some(p=>p.slug===player.slug)) return 'Spieler bereits vergeben.';
    if (!Number.isSafeInteger(player.price) || player.price<=0) return 'Ungültiger Preis.';
    if (player.stalePrice) return 'Preis veraltet.';
    const owned=roster(state, manager);
    if (player.price>state.budget-owned.reduce((sum,p)=>sum+p.price,0)) return 'Budget reicht nicht.';
    if (state.clubLimit && owned.filter(p=>p.club===player.club).length>=state.clubLimit)
      return 'Vereinslimit erreicht.';
    return '';
  }

  function pick(state, player) {
    const manager=turn(state);
    if (manager===null) throw new Error('Draft beendet.');
    if (player!==null) {
      const error=reason(state,player);
      if (error) throw new Error(error);
    }
    const entry=player!==null ? {manager, slug:player.slug, price:player.price, club:player.club} :
      {manager, slug:null, price:0, club:null};
    return {...state, picks:[...state.picks, entry]};
  }

  function auto(state, players, queue) {
    const bySlug=new Map(players.map(p=>[p.slug,p]));
    for (const slug of queue) {
      const player=bySlug.get(slug);
      if (player && !reason(state,player)) return player;
    }
    return null;
  }

  return {create, turn, pick, roster, reason, auto};
})();
if (typeof module!=='undefined' && module.exports) module.exports=DraftEngine;

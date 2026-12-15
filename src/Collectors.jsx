import React, { useEffect, useState } from 'react';
import { Search, UsersRound } from 'lucide-react';
import { Avatar } from './Avatar.jsx';
import { RatingStars } from './ItemArt.jsx';
import { DealerBadge } from './Dealer.jsx';
import { FollowButton } from './FollowButton.jsx';

// The Collectors tab on Discover: people to follow. The list is members who set up a profile (photo or bio), sell something or show
// their collection; anyone else is found by name.
export function Collectors({ service, session, hasPhoto = false, onOpen, onJoin, onEditProfile }) {
  const [people, setPeople] = useState(null), [found, setFound] = useState(null), [query, setQuery] = useState(''), [error, setError] = useState('');
  const userId = session?.user?.id, text = query.trim();
  useEffect(() => {
    let alive = true; setError('');
    service.browseCollectors().then(list => { if (alive) setPeople(list || []); }).catch(() => { if (alive) { setPeople([]); setError('We could not load collectors right now. Please try again.'); } });
    return () => { alive = false; };
  }, [service, userId]);
  useEffect(() => {
    setFound(null);
    if (text.length < 2) return undefined;
    let alive = true;
    const timer = setTimeout(async () => {
      try {
        const list = await service.searchCollectors(text);
        const infos = userId ? await Promise.all(list.map(person => service.getFollowInfo(person.id).catch(() => null))) : [];
        if (alive) setFound(list.map((person, index) => ({ ...person, ...(infos[index] ? { is_following: infos[index].is_following, push: infos[index].push, followers: infos[index].followers } : {}) })));
      } catch { if (alive) setFound([]); }
    }, 250);
    return () => { alive = false; clearTimeout(timer); };
  }, [service, text, userId]);
  const updateFollow = (id, info) => {
    const apply = list => list && list.map(person => person.id === id ? { ...person, is_following: info.is_following, push: info.push, followers: info.followers } : person);
    setPeople(apply); setFound(apply);
  };
  const searching = text.length >= 2, shown = searching ? found : people;
  return <div className="collectors-tab">
    <p className="collectors-lead">Follow someone and we will let you know when they list something new.</p>
    <label className="search"><Search size={17}/><input aria-label="Search collectors by name" value={query} maxLength={50} onChange={e => setQuery(e.target.value)} placeholder="Find someone by name"/></label>
    {error && <p role="alert" className="error">{error}</p>}
    {!shown ? <p role="status" className="empty-state">{searching ? 'Searching…' : 'Loading collectors…'}</p>
      : !shown.length ? !error && <div className="empty-state"><UsersRound size={34}/><h3>{searching ? 'No one by that name.' : 'No collectors here yet.'}</h3><p>{searching ? 'Check the spelling, or try part of the name.' : 'Add a photo to your profile and you will be the first.'}</p></div>
      : <ul className="collectors-list">{shown.map(person => <li key={person.id} className="collector-card">
        <a href={`/${person.slug}`} className="collector-card-link" onClick={onOpen(person.slug)}>
          <Avatar name={person.display_name} url={person.avatar_url} size={96}/>
          <strong>{person.display_name}</strong>
        </a>
        {person.bio && <p className="collector-card-bio">{person.bio}</p>}
        <span className="collector-card-facts">{facts(person)}</span>
        {person.rating_count > 0 && <RatingStars value={person.rating_avg} count={person.rating_count} size={13}/>}
        {person.trusted_dealer && <DealerBadge/>}
        {person.id !== userId && <FollowButton service={service} store={person} session={session} info={person} onInfo={info => updateFollow(person.id, info)} onJoin={onJoin}/>}
      </li>)}</ul>}
    {!searching && !!people && !(userId && hasPhoto) && <div className="collectors-invite"><div><strong>Build your own following</strong><p>Add a photo and a short bio, and collectors can find and follow you here. You don't need anything for sale.</p></div>
      <button type="button" className="primary" onClick={userId ? onEditProfile : onJoin}>{userId ? 'Set up my profile' : 'Join Credabilia'}</button></div>}
  </div>;
}

function facts(person) {
  const parts = [];
  if (person.followers > 0) parts.push(`${person.followers} follower${person.followers === 1 ? '' : 's'}`);
  if (person.items > 0) parts.push(`${person.items} for sale`);
  if (person.shown > 0) parts.push(`${person.shown} in their collection`);
  return parts.join(' · ') || 'Collector';
}

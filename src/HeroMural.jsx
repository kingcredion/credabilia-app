import React from 'react';
import './hero-murals.css';

// Decorative artwork: page headings describe the action without duplicate screen-reader copy.
export function HeroMural({ scene }) {
  return <picture className="hero-mural" aria-hidden="true">
    <source media="(max-width: 760px)" srcSet={`/brand/hero-line-watermarks/${scene}-600-v1.webp`}/>
    <img src={`/brand/hero-line-watermarks/${scene}-1200-v1.webp`} width="1536" height="1024" alt="" decoding="async"/>
  </picture>;
}

"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { ArrowUpRight, Heart, MessageCircle } from "lucide-react";
import { Brand } from "./Brand";
import { ThemeToggle } from "./ThemeToggle";

const views = [
  { tab: "Feed", title: "Life between", accent: "lectures.", copy: "Catch up with friends, find a club and see what’s happening around college.", name: "Anya Sharma", handle: "@anya", caption: "One free period well spent.", reply: "Same time tomorrow?" },
  { tab: "Messages", title: "From a text", accent: "to a plan.", copy: "Message classmates, share posts with friends and pick a time to meet up.", name: "Kabir Mehta", handle: "@kabir", caption: "Canteen after class?", reply: "Save me a seat!" },
  { tab: "Clubs", title: "Find your", accent: "people.", copy: "Explore student clubs and meet the people behind your next project, gig or game.", name: "Photo Society", handle: "@photosoc", caption: "Meet at 4 by the library.", reply: "Can I bring a friend?" },
];

export function Preview({ index = 0 }: { index?: number }) {
  const view = views[index];
  const isChat = view.tab === "Messages";
  return <div className="preview" aria-label={view.tab + " preview"}>
    <div className="photo-stack">
      <div className={isChat ? "snapshot sample-thread" : "snapshot"}>
        <div className="snap-author">
          <span className={"portrait face-" + index} />
          <div><b>{view.name}</b><small>{view.handle}</small></div>
          <span className="snap-time">2m ago</span>
        </div>
        {isChat && <p>Where are you guys?</p>}
        <Image className="snap-photo" src="/between-lectures.webp" alt="Three friends laughing on the steps after class" width={1060} height={848} priority unoptimized draggable={false} />
        {isChat ? <p>On the steps outside!</p> : view.tab === "Clubs"
          ? <div className="snap-foot">Photo walk · Fri</div>
          : <div className="snap-foot"><Heart size={21} fill="var(--lime)" /> 24 <MessageCircle size={20}/> 6</div>}
      </div>
      <svg className="emphasis" viewBox="0 0 83 79" fill="none" stroke="currentColor" strokeWidth="6" strokeLinecap="round" aria-hidden>
        <path d="M59 33 54 6M37 48 10 22M28 68 4 71"/>
      </svg>
      <div className="example-chat" key={view.tab} aria-live="polite">
        <p>{view.caption}</p><p>{view.reply}</p>
      </div>
    </div>
  </div>;
}

export function LandingPage() {
  const [index, setIndex] = useState(0);
  const view = views[index];
  return (
    <div className="welcome">
      <header className="public-bar">
        <Brand />
        <nav className="switcher" aria-label="Explore Unitter">
          {views.map(({ tab }, i) => <button key={tab} type="button" aria-pressed={i === index} onClick={() => setIndex(i)}>{tab}</button>)}
        </nav>
        <div className="public-actions">
          <ThemeToggle />
          <Link href="/login" className="press paper">Sign in</Link>
        </div>
      </header>
      <div className="hero">
        <div className="intro">
          <h1>{view.title}<br/><span>{view.accent}
            <svg viewBox="0 0 382 24" preserveAspectRatio="none" aria-hidden><path d="M6 18Q161 -2 376 16" stroke="white" strokeWidth="10" fill="none" strokeLinecap="round"/></svg>
          </span></h1>
          <p>{view.copy}</p>
          <Link href="/register" className="press">Join Unitter <ArrowUpRight size={21}/></Link>
        </div>
        <Preview index={index}/>
      </div>
    </div>
  );
}

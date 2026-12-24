"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpRight, Heart, MessageCircle } from "lucide-react";
import { Brand } from "./Brand";
import { ThemeToggle } from "./ThemeToggle";

const views = [
  { tab: "Feed", title: "Life between", accent: "lectures.", copy: "Catch up with friends, find a club and see what’s happening around college.", name: "Anya Sharma", handle: "@anya", caption: "One free period well spent.", reply: "Same time tomorrow?" },
  { tab: "Messages", title: "From a text", accent: "to a plan.", copy: "Message classmates, share posts with friends and pick a time to meet up.", name: "Kabir Mehta", handle: "@kabir", caption: "Canteen after class?", reply: "Save me a seat!" },
  { tab: "Clubs", title: "Find your", accent: "people.", copy: "Explore student clubs and meet the people behind your next project, gig or game.", name: "Music Club", handle: "@musicclub", caption: "Friday at six!", reply: "Can I bring a friend?" },
];

export function Preview({ index = 0 }: { index?: number }) {
  const view = views[index];
  const isClub = view.tab === "Clubs";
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
        <Image className="snap-photo" src={isClub ? "/open-mic.webp" : "/between-lectures.webp"} alt={isClub ? "A singer performing at an open mic" : "Three friends laughing on the steps after class"} width={1060} height={848} priority unoptimized draggable={false} />
        {isChat ? <p>On the steps outside!</p> : isClub
          ? <div className="snap-foot">Open mic</div>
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

function ScrollStory() {
  return (
    <div className="story">
      <div className="notice-strip" aria-hidden="true" data-motion>
        <div>
          {["Open mics", "Study groups", "Photo walks", "Hackathons", "Pick-up games", "Film nights", "Open mics", "Study groups"].map((topic, i) =>
            <span key={i}>{topic}</span>
          )}
        </div>
      </div>

      <section id="feed" className="chapter" data-motion>
        <div className="chapter-copy">
          <span>01 / Feed</span>
          <h2>Look what’s on <em>tonight.</em></h2>
          <p>See what classmates and clubs are posting. Tap a hashtag to find the next gig, a study group or a teammate.</p>
        </div>
        <figure className="gig" aria-label="Example feed post">
          <div className="snap-author">
            <span className="portrait face-2" />
            <div><b>Music Club</b><small>@musicclub</small></div>
            <span className="snap-time">15m ago</span>
          </div>
          <Image src="/open-mic.webp" alt="A singer playing guitar under courtyard lights" width={1020} height={680} unoptimized draggable={false} />
          <figcaption>One mic, six acts. Who’s coming? <b>#OpenMic</b></figcaption>
          <div className="gig-ticket"><b>FRI</b>6 PM</div>
        </figure>
      </section>

      <section id="messages" className="chapter" data-motion>
        <div className="chapter-copy">
          <span>02 / Messages</span>
          <h2>“You going?”<br/><em>“I am now.”</em></h2>
          <p>Share a post in a direct message. Pick a meeting spot and work out who’s saving seats.</p>
        </div>
        <div className="plan" role="group" aria-label="Sample conversation">
          <svg viewBox="0 0 460 312" fill="none" aria-hidden="true">
            <path pathLength="1" d="M8 172C-13 61 90 1 188 34S386 97 355 40C332-2 276 40 341 81S481 163 432 241Q411 271 353 291M368 268L350 292L378 299" />
          </svg>
          <p><span className="portrait face-1" /><span>Open mic at six?</span></p>
          <p><span>I’m in. By the library at 5:45?</span></p>
          <p><span className="portrait face-1" /><span>Deal. I’ll bring chai.</span></p>
        </div>
      </section>

      <section id="clubs" className="chapter" data-motion>
        <div className="chapter-copy">
          <span>03 / Clubs</span>
          <h2>Meet the people <em>behind it.</em></h2>
          <p>Look up the club that put on the show. Read its posts, see who runs it and message a coordinator about joining.</p>
        </div>
        <div className="club-posters" aria-hidden="true">
          <div className="poster poster-film"><span>Film society</span><b>Film<br/>night</b></div>
          <div className="poster poster-code"><span>Code club</span><b>&lt;/&gt;</b></div>
          <div className="poster poster-music">
            <span>Music club <span>Vol. 01</span></span>
            <b>Open<br/>mic</b>
            <div className="record" />
            <span>Friday <span>6 PM</span></span>
          </div>
        </div>
      </section>
    </div>
  );
}

function LandingFooter() {
  return (
    <footer className="landing-footer">
      <div className="footer-inner">
        <section id="questions" className="questions">
          <h2>Before you join</h2>
          <div>
            <details>
              <summary>Who can join Unitter?</summary>
              <p>Students and alumni with an @ipec.org.in college email can join. You’ll need access to that inbox for your verification code.</p>
            </details>
            <details>
              <summary>What do I need to sign up?</summary>
              <p>Have your roll number or ERP ID ready, plus a clear photo of your college ID or fee receipt showing your name and enrollment details.</p>
            </details>
            <details>
              <summary>Who can see my posts?</summary>
              <p>Posts are visible to signed-in members, including people who don’t follow you. Use direct messages for one-to-one conversations.</p>
            </details>
          </div>
        </section>
        <div className="last-call" data-motion>
          <h2>See you after <span>class.
            <svg aria-hidden="true" viewBox="0 0 280 142" preserveAspectRatio="none">
              <path pathLength="1" d="M223 16C141-9 3 27 6 79C10 160 282 145 273 62C268 22 176 5 119 22"/>
            </svg>
          </span></h2>
          <Link className="press" href="/register">Join Unitter <ArrowUpRight size={21}/></Link>
        </div>
        <div className="footer-links">
          <Brand href="#top" />
          <nav aria-label="Footer">
            <a href="#feed">Feed</a>
            <a href="#messages">Messages</a>
            <a href="#clubs">Clubs</a>
            <a href="#questions">FAQ</a>
            <Link href="/login">Sign in</Link>
          </nav>
          <a href="#top">Back to top <ArrowUp size={17} /></a>
        </div>
        <small>© {new Date().getFullYear()} Unitter. All rights reserved.</small>
      </div>
    </footer>
  );
}

export function LandingPage() {
  const [index, setIndex] = useState(0);
  const view = views[index];
  const page = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const parts = Array.from(page.current!.querySelectorAll<HTMLElement>("[data-motion]"));
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;

    // Track the position of each scene without re-rendering the page on scroll.
    function draw() {
      frame = 0;
      const height = window.innerHeight;
      const boxes = parts.map(part => part.getBoundingClientRect());
      parts.forEach((part, i) => {
        const { top, height: size } = boxes[i];
        const progress = (height - top) / (height + size);
        part.style.setProperty("--progress", Math.max(0, Math.min(1, progress)).toFixed(4));
      });
    }
    function schedule() {
      if (!frame && !reduced.matches) frame = requestAnimationFrame(draw);
    }
    const resize = new ResizeObserver(schedule);
    resize.observe(page.current!);
    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    reduced.addEventListener("change", schedule);
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      reduced.removeEventListener("change", schedule);
    };
  }, []);

  return (
    <div className="welcome" id="top" ref={page}>
      <div className="opening" data-motion>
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
            <div className="hero-links">
              <Link href="/register" className="press">Join Unitter <ArrowUpRight size={21}/></Link>
              <a href={"#" + view.tab.toLowerCase()}>See how it works <ArrowDown size={18} /></a>
            </div>
          </div>
          <Preview index={index}/>
        </div>
      </div>
      <ScrollStory />
      <LandingFooter />
    </div>
  );
}

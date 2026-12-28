import React from 'react';
import { Cpu, Heart, ShieldCheck, Target, Users, Zap } from 'lucide-react';

interface AboutPageProps {
  navigate: (path: string) => void;
}

export const AboutPage: React.FC<AboutPageProps> = ({ navigate }) => {
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-16 space-y-16">
      {/* Intro */}
      <div className="text-center space-y-4">
        <span className="text-xs font-bold uppercase tracking-wider text-ori-accent">
          Our Mission
        </span>
        <h1 className="text-3xl sm:text-5xl font-extrabold text-ori-primary tracking-tight">
          Empowering the next generation of builders and inventors
        </h1>
        <p className="text-base text-ori-muted max-w-2xl mx-auto leading-relaxed">
          CraftoLearn (also searched as Crafto Learn or Crafto), built by Origlena, was born out of a simple observation: students spend years learning physics and computer science through textbooks, yet rarely get the chance to connect a real circuit or program an actual microcontroller.
        </p>
      </div>

      {/* Core Principles */}
      <section aria-label="Core principles" className="grid grid-cols-1 md:grid-cols-2 gap-8">
        <article className="p-8 border border-ori-border bg-white space-y-3">
          <div className="w-10 h-10 border border-ori-border bg-ori-accent/10 text-ori-accent flex items-center justify-center">
            <Target className="w-5 h-5" />
          </div>
          <h2 className="text-lg font-display font-bold text-ori-primary">Real Engineering, Not Toys</h2>
          <p className="text-xs text-ori-muted leading-relaxed">
            We use industrial-standard electronic sensors, microcontroller boards, and real code (C++/Python). When students build a project with CraftoLearn, they gain practical skills that prepare them for future engineering disciplines.
          </p>
        </article>

        <article className="p-8 border border-ori-border bg-white space-y-3">
          <div className="w-10 h-10 border border-ori-border bg-white text-ori-muted flex items-center justify-center">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <h2 className="text-lg font-display font-bold text-ori-primary">Zero Guesswork Scaffolding</h2>
          <p className="text-xs text-ori-muted leading-relaxed">
            Every step is clearly explained with pin diagrams, color-coded wiring guides, and troubleshooting notes. Students learn how to debug mistakes instead of getting frustrated.
          </p>
        </article>
      </section>

      {/* Story */}
      <section className="bg-ori-primary text-white border border-ori-border p-8 sm:p-12 space-y-6">
        <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
          "Build real things. Learn how they work."
        </h2>
        <p className="text-sm text-ori-border leading-relaxed">
          From smart plant watering sensors to obstacle-avoiding robotic vehicles, our mission is to make STEM education experiential, joyful, and rigorous. Each kit is assembled with carefully tested components and backed by comprehensive interactive digital lab materials — dispatched across West Bengal (Kolkata, Siliguri, Balurghat, Durgapur, Howrah) and Pan-India with free delivery above ₹999.
        </p>
        <nav aria-label="Explore CraftoLearn" className="pt-2 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/kits')}
            className="px-5 py-2.5 border border-ori-border text-xs font-bold text-ori-primary bg-emerald-400 hover:bg-emerald-300 transition-colors cursor-pointer"
          >
            Explore Project Kits
          </button>
          <button
            type="button"
            onClick={() => navigate('/parts')}
            className="px-4 py-2.5 border border-white/25 text-xs font-semibold text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            Browse Spare Parts
          </button>
          <button
            type="button"
            onClick={() => navigate('/guides')}
            className="px-4 py-2.5 border border-white/25 text-xs font-semibold text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            Public Build Guides
          </button>
          <button
            type="button"
            onClick={() => navigate('/learn')}
            className="px-4 py-2.5 border border-white/25 text-xs font-semibold text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            Digital Lab Guides
          </button>
          <button
            type="button"
            onClick={() => navigate('/faq')}
            className="px-4 py-2.5 border border-white/25 text-xs font-semibold text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            Read FAQ
          </button>
        </nav>
      </section>
    </div>
  );
};

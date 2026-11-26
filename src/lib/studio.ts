/**
 * Production Studio module definitions. Every tool either runs through the
 * shared, context-inheriting generator (kind text/image/voice), links to the
 * CAST surface that implements it, or is explicitly marked as planned.
 */
export type ToolKind = 'text' | 'image' | 'voice' | 'link' | 'planned';
export interface StudioTool {
  id: string;
  label: string;
  kind: ToolKind;
  description: string;
  instructions?: string;
  size?: '1024x1024' | '1536x1024' | '1024x1536';
  href?: (base: string) => string;
  needs?: string; // what is required for a planned tool
}
export interface StudioModule {
  id: 'film' | 'game' | 'social' | 'audio' | 'consumer';
  label: string;
  tagline: string;
  cover: string;
  tools: StudioTool[];
}

const role = {
  film: 'You are a showrunner and head of story for premium children’s animation.',
  game: 'You are a senior game designer specialising in cosy, no-fail games for families.',
  social: 'You are a social-first creative director for a beloved family brand.',
  audio: 'You are the head writer of a leading sleep and mindfulness audio studio.',
  consumer: 'You are a consumer products and licensing director for a premium family brand.',
};
export const MODULE_ROLE = role;

export const STUDIO: StudioModule[] = [
  {
    id: 'film', label: 'Film & Animation', tagline: 'From concept to final cut, on-model in every frame.', cover: '/demo/hero-calmlings.jpg',
    tools: [
      { id: 'concept', label: 'Concept development', kind: 'text', description: 'Loglines, premises and episode concepts.', instructions: 'Develop three distinct concepts: title, logline, the mindful practice at its heart, characters, and why it fits the IP.' },
      { id: 'script', label: 'Scriptwriting', kind: 'text', description: 'Screenplay-format scripts in the IP’s tone.', instructions: 'Write a screenplay-format script with scene headings, action, dialogue and narrator lines. Follow every narrative and tone rule.' },
      { id: 'storyboard', label: 'Storyboards', kind: 'link', description: 'Script → shot list → key frames in the workflow engine.', href: (b) => `${b}/workflows` },
      { id: 'shotlist', label: 'Shot lists', kind: 'text', description: 'Shot-by-shot breakdowns with framing and timing.', instructions: 'Produce a numbered shot list as a Markdown list: shot, framing, camera move, duration, characters, action, sound.' },
      { id: 'scene', label: 'Scene generation', kind: 'image', description: 'Cinematic key frames with character rules applied.', size: '1536x1024' },
      { id: 'i2v', label: 'Image-to-video', kind: 'planned', description: 'Animate approved frames.', needs: 'A video provider (Runway, Kling, Seedance or Veo adapters are planned).' },
      { id: 'anim', label: 'Character animation', kind: 'link', description: 'Animation prompts from each character’s motion reference.', href: (b) => `${b}/characters` },
      { id: 'vo', label: 'Voiceover', kind: 'voice', description: 'Narration in a character’s voice profile.' },
      { id: 'sfx', label: 'Sound design', kind: 'planned', description: 'Ambience and effects.', needs: 'A sound provider (ElevenLabs adapter planned).' },
      { id: 'timeline', label: 'Editing timelines', kind: 'planned', description: 'Assemble shots, voice and sound into a cut.', needs: 'Timeline editor (roadmap phase 3).' },
      { id: 'review', label: 'Creative reviews', kind: 'link', description: 'Approval queue and consistency reviews.', href: (b) => `${b}/approvals` },
    ],
  },
  {
    id: 'game', label: 'Game Studio', tagline: 'Playable worlds that feel like the IP.', cover: '/demo/env-garden.jpg',
    tools: [
      { id: 'concept', label: 'Game concept', kind: 'text', description: 'High-concept pitches with core loop.', instructions: 'Pitch two game concepts: title, platform, core loop, session length, progression, how the IP’s practices become mechanics, and monetisation that respects a young audience.' },
      { id: 'gdd', label: 'Game design document', kind: 'text', description: 'Structured GDD sections.', instructions: 'Write a concise game design document in Markdown: overview, pillars, core loop, mechanics, characters and abilities, levels/areas, UI/UX, audio, accessibility, monetisation, risks.' },
      { id: 'mechanics', label: 'Gameplay mechanics', kind: 'text', description: 'Mechanics derived from character practices.', instructions: 'Design five gameplay mechanics, each tied to a character’s practice, with inputs, feedback, tuning parameters and a no-fail fallback.' },
      { id: 'env', label: 'Environment design', kind: 'image', description: 'Explorable environment key art.', size: '1536x1024' },
      { id: 'charassets', label: 'Character assets', kind: 'link', description: 'Turnarounds and poses from Character Studio.', href: (b) => `${b}/characters` },
      { id: 'ui', label: 'UI generation', kind: 'image', description: 'HUD and menu mock-ups in the IP’s visual language.', size: '1536x1024' },
      { id: 'proto', label: 'Interactive web prototypes', kind: 'planned', description: 'Generate playable HTML prototypes.', needs: 'Sandboxed prototype runtime (roadmap phase 3).' },
      { id: 'export', label: 'Asset exports', kind: 'link', description: 'Collections and downloads from the asset library.', href: (b) => `${b}/assets` },
      { id: 'playtest', label: 'Playtesting & feedback', kind: 'planned', description: 'Session capture and feedback synthesis.', needs: 'Playtest SDK (roadmap).' },
    ],
  },
  {
    id: 'social', label: 'Social Studio', tagline: 'Always-on storytelling, formatted for every feed.', cover: '/demo/scene-holiday.jpg',
    tools: [
      { id: 'ideas', label: 'Content ideation', kind: 'text', description: 'Post ideas with hooks.', instructions: 'Generate ten short-form content ideas: hook in the first two seconds, format, characters, the calm takeaway.' },
      { id: 'calendar', label: 'Social calendar', kind: 'text', description: 'A four-week posting calendar.', instructions: 'Create a four-week social calendar as a Markdown list grouped by week: date, platform, format, concept, caption draft, asset needed.' },
      { id: 'campaign', label: 'Campaign development', kind: 'link', description: 'Concepts, captions, hero visual and approval as a workflow.', href: (b) => `${b}/workflows` },
      { id: 'format', label: 'Platform formatting', kind: 'text', description: 'Adapt one idea for every platform.', instructions: 'Adapt the brief for Instagram Reels, TikTok, YouTube Shorts and Pinterest: aspect ratio, length, safe zones, caption, hashtags (max 5), accessibility alt text.' },
      { id: 'visual', label: 'Short-form visuals', kind: 'image', description: 'Portrait hero frames for posts.', size: '1024x1536' },
      { id: 'video', label: 'Short-form video production', kind: 'planned', description: 'Generate and cut vertical video.', needs: 'A video provider and timeline editor.' },
      { id: 'experiments', label: 'Creative experimentation', kind: 'text', description: 'A/B variants with hypotheses.', instructions: 'Propose four A/B test variants: hypothesis, the single variable changed, success metric, and copy for each variant.' },
      { id: 'perf', label: 'Performance tracking', kind: 'planned', description: 'Post performance from platform APIs.', needs: 'Platform analytics connectors (Meta, TikTok, YouTube).' },
    ],
  },
  {
    id: 'audio', label: 'Audio & Story Studio', tagline: 'Stories that slow the world down.', cover: '/demo/scene-sunset-road.jpg',
    tools: [
      { id: 'narrative', label: 'Narrative development', kind: 'text', description: 'Story arcs and series bibles.', instructions: 'Develop a story arc: premise, the practice it teaches, beginning-middle-settling structure, character beats, and the closing image.' },
      { id: 'sleep', label: 'Sleep Stories', kind: 'text', description: 'Wind-down stories following Sleep Story rules.', instructions: 'Write a Sleep Story of about 900 words. Second-person invitations to breathe, rich sensory description, steadily slowing pace, no new excitement in the final third, ending in stillness.', },
      { id: 'episodic', label: 'Episodic storytelling', kind: 'text', description: 'Episode outlines for a series.', instructions: 'Outline six episodes: title, logline, practice, featured characters, emotional beat.' },
      { id: 'dialogue', label: 'Character dialogue', kind: 'text', description: 'Dialogue in each character’s voice.', instructions: 'Write a short dialogue scene. Keep each character’s voice distinct and consistent with their profile.' },
      { id: 'voice', label: 'Voice generation', kind: 'voice', description: 'Synthesise narration in a character voice.' },
      { id: 'music', label: 'Music & soundscapes', kind: 'planned', description: 'Ambient beds and themes.', needs: 'A music provider (ElevenLabs Music / Replicate adapters planned).' },
    ],
  },
  {
    id: 'consumer', label: 'Consumer Products Studio', tagline: 'Premium products, exactly on-model.', cover: '/demo/product-plush-blue.jpg',
    tools: [
      { id: 'concepts', label: 'Merchandise concepts', kind: 'text', description: 'Product line concepts by category.', instructions: 'Propose a product line: 6 SKUs with category, target price band, materials, the character and the calm benefit, and retail channel.' },
      { id: 'plush', label: 'Plush toy development', kind: 'image', description: 'Plush design renders.', size: '1024x1024', instructions: 'Product photograph of a premium plush toy of the character on a clean light studio sweep, soft shadows, retail quality, exactly on-model.' },
      { id: 'packaging', label: 'Packaging design', kind: 'image', description: 'Packaging concepts.', size: '1024x1024', instructions: 'Premium gift packaging concept photographed on a studio table. No readable text.' },
      { id: 'viz', label: 'Product visualisation', kind: 'image', description: 'Lifestyle product shots.', size: '1536x1024', instructions: 'Lifestyle product photograph in a calm, softly lit child’s bedroom.' },
      { id: 'retail', label: 'Retail mockups', kind: 'image', description: 'Shelf and display mockups.', size: '1536x1024', instructions: 'Retail store shelf display mockup featuring the product range, premium boutique setting, no readable text.' },
      { id: 'deck', label: 'Licensing presentations', kind: 'text', description: 'Licensing deck outlines.', instructions: 'Write a licensing presentation outline, slide by slide: brand story, audience, character line-up, category opportunities, guardrails, partnership model.' },
      { id: 'spec', label: 'Product specification', kind: 'text', description: 'Manufacturing spec documents.', instructions: 'Write a product specification document: dimensions, materials, colour references (hex from the approved palette), embroidery vs print details, safety standards to test against (e.g. EN 71, ASTM F963), packaging, and fidelity checks against the turnaround.' },
    ],
  },
];

export const studioModule = (id: string) => STUDIO.find((m) => m.id === id);

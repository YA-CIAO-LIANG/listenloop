import type { GenerationRequest } from "@/lib/custom-practice/generation";
import type { VoiceAccent } from "@/lib/ai/types";

/**
 * The night of 2026-12-26 (D307, Joe: "every category at least 20",
 * US$8 approved for the night): new topics for each category short of
 * 20 published official materials, the general categories first, then
 * exam listening while the budget lasts. Each entry is [scenario id,
 * topic]; level, length, and accent are spread in turn so no category
 * leans one way. `key` names the entry, so a stopped run resumes after
 * the ones already made.
 */
type Entry = readonly [scenario: string, topic: string];

const GENERAL: Record<string, readonly Entry[]> = {
  "daily-life": [
    ["restaurant", "asking a server to split the bill and pack leftovers"],
    [
      "coffee-shop",
      "a barista suggesting a drink to someone who dislikes coffee",
    ],
    [
      "supermarket",
      "asking where to find gluten-free bread and paying with a coupon",
    ],
    [
      "online-return",
      "returning shoes bought online that arrived in the wrong size",
    ],
    ["directions", "a tourist asking a local how to walk to the museum"],
    ["doctor", "describing a sore throat and a fever to a family doctor"],
    [
      "pharmacy",
      "asking a pharmacist about cold medicine that won't cause sleepiness",
    ],
    ["bank-post", "sending a package overseas and choosing a delivery option"],
    ["apartment-viewing", "a renter asking about noise, laundry, and pets"],
    ["repairs", "calling a landlord because the kitchen sink is leaking"],
    [
      "emergency",
      "calling for help after seeing a bike accident on the street",
    ],
    ["restaurant", "booking a table for a birthday dinner for eight people"],
    ["supermarket", "a shopper comparing two brands of cereal with a friend"],
    ["directions", "asking a bus driver which stop is closest to the hospital"],
  ],
  travel: [
    [
      "airport-check-in",
      "checking in with an overweight suitcase and asking about fees",
    ],
    ["immigration", "explaining a short business trip to a border officer"],
    [
      "hotel",
      "asking the front desk to change a room because the air conditioner is broken",
    ],
    [
      "sightseeing",
      "a guide introducing an old harbor town and its lighthouse",
    ],
    [
      "car-rental",
      "picking up a rental car and asking about insurance and fuel",
    ],
    [
      "lost",
      "a traveler who left a backpack on the train asking lost and found",
    ],
    ["train-station", "changing a ticket after missing the last train"],
    [
      "tour-booking",
      "booking a whale-watching tour and asking about seasickness",
    ],
    ["hotel", "checking out early and asking the hotel to store luggage"],
    ["airport-check-in", "asking for a window seat and a vegetarian meal"],
    ["sightseeing", "an audio guide describing a famous city bridge at night"],
    ["lost", "asking a police officer for help after losing a passport"],
    [
      "train-station",
      "a couple choosing between a fast train and a cheaper slow one",
    ],
    ["tour-booking", "asking a travel agent about a three-day island trip"],
    [
      "immigration",
      "answering questions about fruit and food in a suitcase at customs",
    ],
  ],
  "study-abroad": [
    [
      "arrival-check-in",
      "a new student picking up an ID card and a campus map",
    ],
    [
      "bank-account",
      "a student opening a bank account and ordering a debit card",
    ],
    ["phone-plan", "comparing student phone plans with unlimited data"],
    ["roommates", "two new roommates agreeing on cleaning and quiet hours"],
    [
      "dorm-rules",
      "a resident assistant explaining guest rules and fire drills",
    ],
    [
      "international-office",
      "asking an adviser about working part-time on a student visa",
    ],
    [
      "course-registration",
      "a student who can't get into a full class asking for help",
    ],
    ["health-center", "making an appointment at the campus clinic for a rash"],
    ["campus-job-interview", "interviewing for a job at the campus bookstore"],
    ["club-fair", "a student asking about the hiking club at a club fair"],
    [
      "roommates",
      "a roommate politely asking the other to stop borrowing food",
    ],
    [
      "international-office",
      "renewing a student visa document before a holiday trip",
    ],
    [
      "arrival-check-in",
      "a student arriving late at night and getting temporary housing",
    ],
    [
      "phone-plan",
      "a student whose phone doesn't work abroad asking a shop for help",
    ],
    ["club-fair", "a student signing up for a language exchange club"],
  ],
  "casual-american": [
    [
      "friends-chat",
      "two friends talking about a concert they went to last night",
    ],
    [
      "small-talk",
      "chatting with a neighbor in the elevator about the weather",
    ],
    [
      "weekend-plans",
      "friends choosing between a beach day and a movie marathon",
    ],
    ["fitness", "a friend convincing another to try a morning running group"],
    ["food-picks", "a food lover recommending the best taco place in town"],
    ["shows-movies", "two friends arguing about the ending of a TV series"],
    [
      "slang",
      "an American friend explaining phrases like 'no cap' and 'low-key'",
    ],
    ["social-media", "friends talking about taking a break from social media"],
    ["holidays", "friends planning a Fourth of July barbecue"],
    ["small-talk", "chatting with a stranger while waiting in line for coffee"],
    ["friends-chat", "a friend sharing news about a new puppy"],
    ["weekend-plans", "planning a road trip to see fall leaves"],
    [
      "food-picks",
      "friends deciding where to eat late at night after studying",
    ],
    ["holidays", "a friend describing Thanksgiving dinner with a big family"],
    ["shows-movies", "recommending a funny podcast to a friend"],
  ],
  campus: [
    [
      "class-discussion",
      "students discussing whether homework should be graded",
    ],
    [
      "office-hours",
      "a student asking a professor how to improve an essay grade",
    ],
    ["ta", "a teaching assistant explaining a confusing statistics problem"],
    ["group-project", "a group dividing tasks for a presentation on recycling"],
    ["library", "a librarian helping a student find journal articles"],
    ["academic-integrity", "a talk on citing sources and avoiding plagiarism"],
    [
      "lab-safety",
      "a lab manager explaining goggles, gloves, and chemical spills",
    ],
    ["campus-tour", "a guide showing new students the student center and gym"],
    ["office-hours", "a student asking for an extension after being sick"],
    ["group-project", "a group member who hasn't done their part apologizing"],
    [
      "class-discussion",
      "a seminar on whether cities should ban cars downtown",
    ],
    ["library", "booking a group study room and printing a poster"],
    ["ta", "a TA reviewing common mistakes on a midterm"],
    ["campus-tour", "a guide describing the history of the main library"],
    [
      "academic-integrity",
      "a professor explaining rules for using AI tools in essays",
    ],
  ],
  "academic-writing": [
    ["abstract", "an abstract of a study on sleep and memory in students"],
    ["methods", "describing how a survey on commuting habits was carried out"],
    ["literature-review", "reviewing research on bilingual children"],
    ["academic-paragraph", "a paragraph arguing that green roofs cool cities"],
    ["conference-talk", "a short conference talk on plastic in rivers"],
    ["research-proposal", "proposing a study of screen time and teen sleep"],
    ["peer-review-feedback", "two classmates giving feedback on a draft essay"],
    [
      "thesis-defense",
      "a student answering a committee's questions about sample size",
    ],
    ["abstract", "an abstract of a study on music and focus"],
    [
      "methods",
      "explaining an experiment with plant growth under colored light",
    ],
    [
      "literature-review",
      "summarizing research on remote work and productivity",
    ],
    [
      "academic-paragraph",
      "a paragraph comparing online and in-person classes",
    ],
    ["conference-talk", "a talk introducing results on urban bird songs"],
    [
      "research-proposal",
      "proposing research on food waste in school cafeterias",
    ],
    [
      "peer-review-feedback",
      "a tutor helping a student make a thesis statement clearer",
    ],
  ],
  business: [
    [
      "job-interview",
      "answering 'tell me about a challenge you solved' in an interview",
    ],
    ["elevator-pitch", "pitching a mobile app that helps people share rides"],
    ["meeting", "a team meeting about a delayed product launch"],
    ["phone-call", "calling a supplier to change a delivery date"],
    ["email-aloud", "reading an email that announces a new office policy"],
    [
      "product-presentation",
      "presenting a new water bottle that tracks drinking",
    ],
    ["negotiation", "negotiating price and delivery for a large order"],
    [
      "customer-service",
      "helping a customer whose online order was charged twice",
    ],
    [
      "coworker-chat",
      "coworkers chatting about a new coffee machine and lunch plans",
    ],
    [
      "performance-feedback",
      "a manager giving positive and constructive feedback",
    ],
    ["meeting", "a short meeting to plan a company volunteer day"],
    ["phone-call", "leaving a voicemail to reschedule a client meeting"],
    [
      "negotiation",
      "a freelancer discussing rates and deadlines with a client",
    ],
    ["customer-service", "handling a complaint about a late hotel shuttle"],
    ["coworker-chat", "a coworker asking for help with a spreadsheet"],
  ],
  news: [
    ["news-tech", "a report on a city testing self-driving buses"],
    [
      "news-business",
      "a report on a small bakery growing through online orders",
    ],
    ["news-health", "a report on the benefits of short walks after meals"],
    ["news-environment", "a report on volunteers cleaning up a beach"],
    [
      "news-education",
      "a report on a school starting classes later in the morning",
    ],
    [
      "news-sports",
      "a report on a local team winning a close basketball final",
    ],
    ["news-culture", "a report on a museum opening a free night for families"],
    ["news-science", "a report on scientists finding a new species of frog"],
    ["news-tech", "a report on phones that can be repaired at home"],
    ["news-business", "a report on a four-day work week trial"],
    ["news-health", "a report on teenagers and sleep during exams"],
    ["news-environment", "a report on a city planting thousands of trees"],
    [
      "news-education",
      "a report on students learning to code in primary school",
    ],
    [
      "news-culture",
      "a report on a street food festival returning after years",
    ],
    ["news-science", "a report on a comet visible in the night sky this week"],
  ],
  "talks-stories": [
    ["ted-talk", "a short talk on why being bored can make us creative"],
    ["personal-growth", "a speaker on learning to fail without giving up"],
    [
      "podcast-interview",
      "a podcast host interviewing a chef about starting a food truck",
    ],
    [
      "book-review",
      "reviewing a novel about a girl who sails around the world",
    ],
    [
      "travel-story",
      "a traveler telling a funny story about getting lost in Tokyo",
    ],
    ["inspirational", "a coach's talk before a big game"],
    [
      "podcast-interview",
      "an interview with a nurse about working night shifts",
    ],
  ],
  health: [
    ["symptoms", "describing headaches and dizziness to a nurse"],
    ["dentist", "a dentist explaining a filling and how to care for teeth"],
    [
      "appointment-booking",
      "booking a check-up and asking about the earliest time",
    ],
    ["insurance-claim", "calling an insurer about a rejected medical claim"],
    [
      "counseling-booking",
      "a student booking a first counseling session about stress",
    ],
    ["eye-exam", "an optometrist testing eyes and talking about glasses"],
    [
      "physical-therapy",
      "a therapist showing knee exercises after a sports injury",
    ],
    ["vaccination", "asking a nurse about a flu shot and side effects"],
    ["symptoms", "a parent describing a child's stomach ache to a doctor"],
    ["dentist", "a patient nervous about a tooth extraction"],
    ["appointment-booking", "changing a doctor's appointment because of work"],
    ["counseling-booking", "asking about online counseling options"],
    [
      "physical-therapy",
      "a therapist giving advice for back pain from sitting",
    ],
    ["eye-exam", "asking about contact lenses for sports"],
    ["vaccination", "getting vaccines before traveling to another country"],
  ],
  relationships: [
    ["family-gathering", "relatives catching up at a family reunion picnic"],
    ["roommate-conflict", "roommates solving a fight about late-night noise"],
    ["dating", "two people on a first date talking about hobbies"],
    ["apologizing", "apologizing to a friend for forgetting their birthday"],
    ["declining-invitation", "politely saying no to a party invitation"],
    ["neighbors", "meeting a new neighbor and offering help with moving"],
    ["comforting-friend", "comforting a friend who didn't get a job"],
    [
      "family-video-call",
      "a grandparent learning to use video calls with a grandchild",
    ],
    ["dating", "a couple planning a weekend trip together"],
    [
      "neighbors",
      "asking a neighbor to keep an eye on the house during a trip",
    ],
    ["apologizing", "a coworker apologizing for a rude email"],
    [
      "declining-invitation",
      "turning down a wedding invitation because of exams",
    ],
    ["comforting-friend", "supporting a friend whose pet is sick"],
    [
      "family-gathering",
      "a family deciding who will cook for a holiday dinner",
    ],
    ["roommate-conflict", "roommates talking about sharing bills fairly"],
  ],
  tech: [
    ["tech-support", "helping someone whose laptop won't connect to Wi-Fi"],
    [
      "online-shopping-refund",
      "asking for a refund for headphones that stopped working",
    ],
    [
      "account-security",
      "setting up two-step verification after a suspicious login",
    ],
    ["ai-tools", "coworkers talking about using AI to summarize meeting notes"],
    ["remote-work", "a remote team planning time zones for meetings"],
    ["smartphone-setup", "helping a parent move photos to a new phone"],
    ["video-call-issues", "fixing an echo and a frozen screen on a video call"],
    ["subscriptions", "canceling a streaming subscription that keeps charging"],
    ["tech-support", "a printer that prints blank pages"],
    ["account-security", "recognizing a fake email that asks for a password"],
    ["ai-tools", "a teacher explaining how students may use AI for homework"],
    ["remote-work", "setting up a quiet home office for working remotely"],
    ["smartphone-setup", "turning on accessibility settings like bigger text"],
    ["subscriptions", "choosing between monthly and yearly music plans"],
    [
      "video-call-issues",
      "a job interview call where the microphone doesn't work",
    ],
  ],
  "money-admin": [
    ["bank-transfer", "sending money abroad and asking about exchange rates"],
    ["tax-filing", "a student asking what forms to file as a part-time worker"],
    ["paying-bills", "calling about an electricity bill that seems too high"],
    ["lease-terms", "asking a landlord about ending a lease early"],
    [
      "government-office",
      "applying for a driver's license at a government office",
    ],
    ["budgeting", "two friends making a monthly budget for food and rent"],
    [
      "card-dispute",
      "reporting a credit card charge from a store never visited",
    ],
    ["scholarship-application", "asking an adviser about a scholarship essay"],
    ["bank-transfer", "setting up an automatic transfer to a savings account"],
    ["paying-bills", "setting up autopay for phone and internet bills"],
    ["lease-terms", "reading a lease and asking about the security deposit"],
    ["government-office", "replacing a lost ID card"],
    ["budgeting", "a podcast tip on saving money on groceries"],
    ["card-dispute", "a lost wallet and freezing a bank card"],
    ["scholarship-application", "a student practicing a scholarship interview"],
  ],
  career: [
    ["resume-walkthrough", "walking an interviewer through a résumé"],
    ["salary-negotiation", "asking for a higher starting salary politely"],
    ["internship-interview", "an interview for a summer marketing internship"],
    [
      "networking-event",
      "introducing yourself to a manager at a networking event",
    ],
    ["exit-interview", "an employee explaining why they are leaving a job"],
    [
      "career-advice",
      "a mentor advising a student choosing between two majors",
    ],
    ["first-day", "a new employee's first day and meeting the team"],
    ["career-fair", "a student asking a recruiter about entry-level jobs"],
    ["resume-walkthrough", "a career coach giving feedback on a résumé"],
    ["internship-interview", "an interview for a research internship in a lab"],
    ["networking-event", "following up with a contact after an online event"],
    ["career-advice", "advice on switching careers in your thirties"],
    ["first-day", "a manager explaining tools and lunch places to a new hire"],
    ["career-fair", "an employer explaining a graduate training program"],
  ],
  leisure: [
    ["gym-signup", "signing up for a gym and asking about classes"],
    ["sports-chat", "friends talking about a tennis match"],
    ["outdoor-activity", "planning a camping trip and what to pack"],
    ["trip-planning", "friends planning a budget weekend in a nearby city"],
    [
      "music-exhibition",
      "visiting an art exhibition and talking about paintings",
    ],
    ["movie-night", "choosing a movie and snacks for a movie night"],
    ["hobby-class", "a first pottery class and the teacher's instructions"],
    ["ticket-booking", "buying concert tickets on the phone"],
    ["sports-chat", "coworkers chatting about the World Cup"],
    ["outdoor-activity", "a guide giving safety tips before a kayaking trip"],
    ["hobby-class", "joining a beginner photography class"],
    [
      "music-exhibition",
      "friends at a jazz festival choosing which stage to visit",
    ],
    ["gym-signup", "asking a trainer for a plan to get stronger"],
    [
      "ticket-booking",
      "booking tickets for a theme park with a student discount",
    ],
  ],
  food: [
    ["restaurant-booking", "booking a table and asking about a quiet corner"],
    ["recipe", "how to make a simple tomato and egg stir-fry"],
    ["dietary-needs", "a guest explaining a nut allergy to a host"],
    ["farmers-market", "chatting with a farmer about seasonal fruit"],
    ["cooking-class", "a chef teaching how to make fresh pasta"],
    [
      "food-delivery",
      "calling a restaurant about a missing item in a delivery",
    ],
    ["potluck", "friends deciding who brings what to a potluck"],
    ["food-culture", "a talk on breakfast around the world"],
    ["recipe", "how to make banana pancakes for breakfast"],
    ["dietary-needs", "ordering vegan food at a restaurant"],
    ["cooking-class", "a baking class making chocolate chip cookies"],
    ["food-delivery", "choosing dinner on a delivery app with a roommate"],
    ["farmers-market", "asking how to cook an unusual vegetable"],
    ["food-culture", "the story of bubble tea and how it spread"],
  ],
  culture: [
    ["us-holidays", "an introduction to Halloween traditions in the US"],
    ["taiwan-culture", "explaining night markets in Taiwan to a visitor"],
    ["culture-shock", "an exchange student describing culture shock in the US"],
    ["religion-etiquette", "how to behave politely when visiting a temple"],
    ["holiday-dinner", "a host explaining dishes at a Christmas dinner"],
    ["lunar-new-year", "Lunar New Year customs like red envelopes"],
    [
      "gift-giving",
      "friends talking about what gifts are polite in different countries",
    ],
    ["tipping", "a visitor asking how much to tip in the US"],
    ["us-holidays", "an introduction to Thanksgiving and why families gather"],
    ["taiwan-culture", "the Dragon Boat Festival and zongzi"],
    ["culture-shock", "a Taiwanese student surprised by small talk in America"],
    ["gift-giving", "choosing a gift for a host family"],
    ["holiday-dinner", "a guest at a Lunar New Year family dinner"],
    ["tipping", "friends confused about tipping at a coffee shop"],
  ],
  classics: [
    ["fable", "a retelling of Aesop's The Tortoise and the Hare"],
    ["fable", "a retelling of Aesop's The Boy Who Cried Wolf"],
    [
      "fairy-tale",
      "a retelling of the Grimm brothers' The Elves and the Shoemaker",
    ],
    [
      "fairy-tale",
      "a retelling of Hans Christian Andersen's The Ugly Duckling",
    ],
    ["myth", "a retelling of the Greek myth of Icarus"],
    ["myth", "a retelling of the Greek myth of Pandora's box"],
    ["fable", "a retelling of Aesop's The Lion and the Mouse"],
    ["fairy-tale", "a retelling of Andersen's The Emperor's New Clothes"],
    ["myth", "a retelling of the Greek myth of King Midas"],
  ],
  school: [
    ["junior-dialogue", "two classmates planning a science fair project"],
    ["junior-passage", "a short passage about a school's recycling day"],
    ["senior-dialogue", "students discussing which university to apply to"],
    ["senior-passage", "a passage about the history of the bicycle"],
    ["junior-story", "a story about a student who finds a lost dog"],
    ["junior-notice", "a school announcement about sports day"],
    ["senior-story", "a story about a student who learns to be patient"],
    ["senior-speech", "a student council speech about a cleaner school"],
    ["junior-dialogue", "friends talking about their favorite school club"],
  ],
};

/** Exam listening (D57): [part, topic]; the target is spread in turn. */
const EXAM: Record<string, readonly Entry[]> = {
  toefl: [
    ["toefl-campus", "a student asking housing office about moving dorms"],
    ["toefl-lecture-biology", "how bees communicate with dances"],
    ["toefl-lecture-geology", "how caves form in limestone"],
    ["toefl-lecture-history", "the invention of the printing press"],
    ["toefl-lecture-art-history", "Impressionist painters and outdoor light"],
    ["toefl-lecture-psychology", "how habits form in the brain"],
    ["toefl-campus", "a student asking a professor about a missed lab"],
    ["toefl-lecture-biology", "why some animals hibernate"],
    ["toefl-lecture-geology", "what causes earthquakes along fault lines"],
    ["toefl-lecture-history", "the Silk Road and trade between cultures"],
    ["toefl-lecture-art-history", "how ancient Egyptians made paint"],
    ["toefl-lecture-psychology", "the memory effect of testing yourself"],
  ],
  ielts: [
    ["ielts-part1", "booking a homestay and giving personal details"],
    ["ielts-part2", "a guide describing facilities at a new sports center"],
    ["ielts-part3", "two students and a tutor discussing a survey project"],
    ["ielts-part4", "a lecture on how cities manage rainwater"],
    ["ielts-part1", "registering for a cooking course by phone"],
    ["ielts-part2", "a talk about volunteer jobs at a summer festival"],
    ["ielts-part3", "students planning a presentation on tourism"],
    ["ielts-part4", "a lecture on the history of chocolate"],
    ["ielts-part1", "reporting a lost bag at a train station"],
    ["ielts-part2", "a radio talk about changes to a local library"],
    ["ielts-part3", "a tutor giving feedback on a research essay"],
    ["ielts-part4", "a lecture on animal migration"],
  ],
  toeic: [
    ["toeic-responses", "short questions and answers about an office move"],
    ["toeic-conversation", "colleagues discussing a delayed shipment"],
    ["toeic-announcement", "an airport announcement about a gate change"],
    ["toeic-voicemail", "a voicemail confirming a hotel reservation"],
    ["toeic-responses", "short questions about scheduling a meeting room"],
    ["toeic-conversation", "a customer and a clerk talking about a warranty"],
    ["toeic-announcement", "a store announcement about a weekend sale"],
    ["toeic-voicemail", "a message from a dentist's office about a new time"],
    ["toeic-responses", "short questions about a business trip"],
    ["toeic-conversation", "managers planning a training workshop"],
    ["toeic-announcement", "a tour guide's announcement about the schedule"],
    ["toeic-voicemail", "a supplier's message about an order problem"],
  ],
  gept: [
    ["gept-conversation", "a student asking a teacher about a book report"],
    ["gept-short-talk", "an announcement at a zoo about feeding time"],
    ["gept-conversation", "friends planning to go to a night market"],
    ["gept-short-talk", "a radio weather report for the weekend"],
    ["gept-conversation", "a customer returning a shirt at a store"],
    ["gept-short-talk", "a museum guide introducing an exhibit"],
    ["gept-conversation", "two coworkers deciding where to have lunch"],
    ["gept-short-talk", "a school announcement about a typhoon day off"],
    ["gept-conversation", "a patient making a clinic appointment"],
    ["gept-short-talk", "a speech about the benefits of reading"],
    ["gept-conversation", "classmates talking about a group project"],
    ["gept-short-talk", "a train station announcement about a delay"],
  ],
  "hs-listening": [
    ["hs-response", "short replies about weekend plans"],
    ["hs-discourse-dialogue", "students discussing a school trip"],
    ["hs-discourse-talk", "a talk about protecting sea turtles"],
    ["hs-response", "short replies about borrowing a book"],
    ["hs-discourse-dialogue", "a customer ordering at a bubble tea shop"],
    ["hs-discourse-talk", "an announcement about a library's new hours"],
    ["hs-response", "short replies about feeling sick"],
    ["hs-discourse-dialogue", "friends planning a birthday surprise"],
    ["hs-discourse-talk", "a short talk on healthy sleep habits"],
    ["hs-response", "short replies about directions at school"],
    ["hs-discourse-dialogue", "a student asking a teacher about a test"],
    ["hs-discourse-talk", "a guide introducing a national park"],
    ["hs-response", "short replies about a lost umbrella"],
    ["hs-discourse-dialogue", "siblings deciding on a gift for their mother"],
    ["hs-discourse-talk", "a radio report on a marathon"],
    ["hs-response", "short replies about the weather"],
    ["hs-discourse-dialogue", "classmates choosing a club to join"],
    ["hs-discourse-talk", "a school notice about a fire drill"],
    ["hs-discourse-dialogue", "a tourist asking for train information"],
    ["hs-discourse-talk", "a talk about the history of the Olympic Games"],
  ],
  cap: [
    ["cap-response", "short replies about homework"],
    ["cap-discourse-dialogue", "a mother and son making dinner plans"],
    ["cap-discourse-talk", "a teacher's notice about a field trip"],
    ["cap-response", "short replies about a lost pencil case"],
    ["cap-discourse-dialogue", "friends talking about a basketball game"],
    ["cap-discourse-talk", "an announcement at a department store"],
    ["cap-response", "short replies about the time of a movie"],
    ["cap-discourse-dialogue", "a student buying a train ticket"],
    ["cap-discourse-talk", "a short talk about saving water"],
    ["cap-response", "short replies about favorite food"],
    ["cap-discourse-dialogue", "classmates planning a class party"],
    ["cap-discourse-talk", "a radio message about a lost child at a park"],
    ["cap-response", "short replies about a birthday"],
    ["cap-discourse-dialogue", "a customer at a bookstore asking for a comic"],
    ["cap-discourse-talk", "a school notice about a sports day schedule"],
    ["cap-response", "short replies about a rainy day"],
    ["cap-discourse-dialogue", "a student asking a nurse for help"],
    ["cap-discourse-talk", "a guide at a science museum"],
    ["cap-discourse-dialogue", "friends choosing a gift for a teacher"],
    ["cap-discourse-talk", "a talk about keeping pets"],
  ],
};

const LEVELS = [
  "beginner",
  "intermediate",
  "beginner",
  "advanced",
  "intermediate",
];
const LENGTHS = ["30s", "1-2", "30s", "1-2", "2-3"] as const;
const ACCENTS: VoiceAccent[] = ["us", "gb", "au", "in"];

/** Monologue scenarios and exam parts (spoken by one voice). */
function isMonologue(scenario: string, monologues: ReadonlySet<string>) {
  return (
    monologues.has(scenario) ||
    /(lecture|talk|announcement|voicemail|part2|part4|passage|notice|story|speech)$/.test(
      scenario,
    )
  );
}

export type NightSpec = GenerationRequest & { key: string };

export function nightSpecs(
  monologues: ReadonlySet<string>,
  examTargets: Readonly<Record<string, readonly string[]>>,
): NightSpec[] {
  const specs: NightSpec[] = [];
  let n = 0;
  const add = (key: string, scenario: string, topic: string, level: string) => {
    specs.push({
      key,
      scenario,
      topic,
      customScenario: "",
      titleEn: "",
      titleZh: "",
      level,
      length: LENGTHS[n % LENGTHS.length],
      format: isMonologue(scenario, monologues) ? "monologue" : "dialogue",
      accent: ACCENTS[n % ACCENTS.length],
    });
    n += 1;
  };
  for (const [category, entries] of Object.entries(GENERAL)) {
    entries.forEach(([scenario, topic], i) =>
      add(`${category}:${i}`, scenario, topic, LEVELS[(n + i) % LEVELS.length]),
    );
  }
  for (const [exam, entries] of Object.entries(EXAM)) {
    const targets = examTargets[exam] ?? [];
    entries.forEach(([part, topic], i) =>
      add(`${exam}:${i}`, part, topic, targets[i % targets.length]),
    );
  }
  return specs;
}

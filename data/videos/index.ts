import { excerptProblems, parseVideo, type Video } from "@/lib/videos";
import sintel from "./sintel.json";
import tearsOfSteel1 from "./tears-of-steel-1.json";
import tearsOfSteel2 from "./tears-of-steel-2.json";
import tearsOfSteel3 from "./tears-of-steel-3.json";
import tearsOfSteelFull from "./tears-of-steel-full.json";
import nasaLucyTrojanAsteroids from "./nasa-lucy-trojan-asteroids.json";
import nasaLucyLagrangePoints from "./nasa-lucy-lagrange-points.json";
import nasaLucyPlanningALaunch from "./nasa-lucy-planning-a-launch.json";
import nasaLucyDrivingASpacecraft from "./nasa-lucy-driving-a-spacecraft.json";
import nasaBoxPinholeProjector from "./nasa-box-pinhole-projector.json";
import nasaSafelyViewASolarEclipse from "./nasa-safely-view-a-solar-eclipse.json";
import nasaMoonAndTotalSolarEclipse from "./nasa-moon-and-total-solar-eclipse.json";
import nasaFieldGuideToBlackHoles from "./nasa-field-guide-to-black-holes.json";
import nasaBoxOfTreasureFromRyugu from "./nasa-box-of-treasure-from-ryugu.json";
import nasaWhyAsteroidBennu from "./nasa-why-asteroid-bennu.json";
import nasaMysteriesOfVenus from "./nasa-mysteries-of-venus.json";
import nasaLroMoonMysteries from "./nasa-lro-moon-mysteries.json";
import nasaGuideToAGammaRayBurst from "./nasa-guide-to-a-gamma-ray-burst.json";
import nasaExploringUranus from "./nasa-exploring-uranus.json";
import nasaHeliophysicsBigYear from "./nasa-heliophysics-big-year.json";
import nasaStudyingBennuSamples from "./nasa-studying-bennu-samples.json";
import nasaSungrazer5000Comets from "./nasa-sungrazer-5000-comets.json";
import nasaChasingAnAsteroidsShadow from "./nasa-chasing-an-asteroids-shadow.json";
import nasaLroRoadmapToTheMoon from "./nasa-lro-roadmap-to-the-moon.json";
import nasaToBennuAndBack from "./nasa-to-bennu-and-back.json";
import nasaHazardousAsteroidBennu from "./nasa-hazardous-asteroid-bennu.json";
import nasaAuroralBeads from "./nasa-auroral-beads.json";

/**
 * Every published video, in library order. Imported statically so the JSON
 * ships with the build, and validated at import so a bad file fails the
 * build instead of a page. tests/videos.test.ts checks that every JSON file
 * in this folder is listed here. Excerpts must match their source's
 * sentences (excerptOf), so a stale copy of the times fails the build too.
 */
export const videos: readonly Video[] = [
  sintel,
  tearsOfSteel1,
  tearsOfSteel2,
  tearsOfSteel3,
  tearsOfSteelFull,
  nasaLucyTrojanAsteroids,
  nasaLucyLagrangePoints,
  nasaLucyPlanningALaunch,
  nasaLucyDrivingASpacecraft,
  nasaBoxPinholeProjector,
  nasaSafelyViewASolarEclipse,
  nasaMoonAndTotalSolarEclipse,
  nasaFieldGuideToBlackHoles,
  nasaBoxOfTreasureFromRyugu,
  nasaWhyAsteroidBennu,
  nasaMysteriesOfVenus,
  nasaLroMoonMysteries,
  nasaGuideToAGammaRayBurst,
  nasaExploringUranus,
  nasaHeliophysicsBigYear,
  nasaStudyingBennuSamples,
  nasaSungrazer5000Comets,
  nasaChasingAnAsteroidsShadow,
  nasaLroRoadmapToTheMoon,
  nasaToBennuAndBack,
  nasaHazardousAsteroidBennu,
  nasaAuroralBeads,
].map(parseVideo);

const problems = excerptProblems(videos);
if (problems.length > 0) {
  throw new Error(`Excerpts out of sync:\n- ${problems.join("\n- ")}`);
}

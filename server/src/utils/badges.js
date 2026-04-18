export function computeBadges({ helpedCount, trustScore, requestsSolvedAsAuthor }) {
  const badges = new Set();
  if (helpedCount >= 1) badges.add("First Helper");
  if (helpedCount >= 5) badges.add("Community Regular");
  if (helpedCount >= 15) badges.add("Super Helper");
  if (trustScore >= 40) badges.add("Trusted");
  if (trustScore >= 80) badges.add("Highly Trusted");
  if (requestsSolvedAsAuthor >= 3) badges.add("Problem Solver");
  return [...badges];
}

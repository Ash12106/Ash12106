import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const config = JSON.parse(
  await readFile(path.join(root, "profile/config.json"), "utf8"),
);

const token = process.env.GITHUB_TOKEN;
if (!token) {
  console.log(
    "GITHUB_TOKEN is not set, skipping fetch. Cards will use sample data.",
  );
  process.exit(0);
}

const query = `
query ($login: String!) {
  user(login: $login) {
    login
    followers { totalCount }
    pullRequests { totalCount }
    issues { totalCount }
    repositories(first: 100, ownerAffiliations: OWNER, isFork: false) {
      totalCount
      nodes {
        stargazerCount
        languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
          edges {
            size
            node { name color }
          }
        }
      }
    }
    contributionsCollection {
      totalCommitContributions
      totalPullRequestContributions
      totalIssueContributions
      contributionCalendar {
        totalContributions
        weeks {
          contributionDays {
            date
            contributionCount
          }
        }
      }
    }
  }
}`;

const response = await fetch("https://api.github.com/graphql", {
  method: "POST",
  headers: {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
    "User-Agent": "github-square-profile",
  },
  body: JSON.stringify({ query, variables: { login: config.username } }),
});

if (!response.ok) {
  console.error(`GitHub GraphQL request failed: ${response.status}`);
  process.exit(1);
}

const payload = await response.json();
if (payload.errors?.length) {
  console.error("GitHub GraphQL errors:", JSON.stringify(payload.errors));
  process.exit(1);
}

const user = payload.data.user;
const calendar = user.contributionsCollection.contributionCalendar.weeks
  .flatMap((week) => week.contributionDays)
  .map((day) => ({ date: day.date, count: day.contributionCount }));

const languageSizes = new Map();
let stars = 0;
for (const repo of user.repositories.nodes) {
  stars += repo.stargazerCount;
  for (const edge of repo.languages.edges) {
    const current = languageSizes.get(edge.node.name) || {
      name: edge.node.name,
      color: edge.node.color,
      size: 0,
    };
    current.size += edge.size;
    languageSizes.set(edge.node.name, current);
  }
}

const data = {
  fetchedAt: new Date().toISOString(),
  username: user.login,
  followers: user.followers.totalCount,
  repos: user.repositories.totalCount,
  stars,
  pullRequests: user.pullRequests.totalCount,
  issues: user.issues.totalCount,
  commitsPastYear: user.contributionsCollection.totalCommitContributions,
  totalContributions:
    user.contributionsCollection.contributionCalendar.totalContributions,
  calendar,
  languages: [...languageSizes.values()].sort((a, b) => b.size - a.size),
};

await mkdir(path.join(root, "profile/data"), { recursive: true });
await writeFile(
  path.join(root, "profile/data/github.json"),
  JSON.stringify(data, null, 2) + "\n",
);
console.log(
  `Fetched GitHub data for ${data.username}: ${data.totalContributions} contributions, ${data.repos} repos.`,
);

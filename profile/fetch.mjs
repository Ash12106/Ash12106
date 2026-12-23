import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const config = JSON.parse(
  await readFile(path.join(root, "profile/config.json"), "utf8"),
);

const token = process.env.GITHUB_TOKEN;
const requireLive = process.env.PROFILE_REQUIRE_LIVE === "1";
if (!token) {
  if (requireLive) {
    console.error("GITHUB_TOKEN is not set and live data is required.");
    process.exit(1);
  }
  console.log(
    "GITHUB_TOKEN is not set, skipping fetch. Cards will use sample data.",
  );
  process.exit(0);
}

const repoFields = `
  name
  description
  url
  stargazerCount
  forkCount
  pushedAt
  primaryLanguage { name color }
  repositoryTopics(first: 5) {
    nodes { topic { name } }
  }
`;

const query = `
query ($login: String!) {
  user(login: $login) {
    login
    name
    location
    bio
    websiteUrl
    twitterUsername
    followers { totalCount }
    following { totalCount }
    pullRequests { totalCount }
    issues { totalCount }
    pinnedItems(first: 6, types: [REPOSITORY]) {
      nodes {
        ... on Repository { ${repoFields} }
      }
    }
    repositories(first: 100, ownerAffiliations: OWNER, isFork: false, privacy: PUBLIC) {
      totalCount
      nodes {
        ${repoFields}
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
      totalPullRequestReviewContributions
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

function mapProject(repo) {
  return {
    name: repo.name,
    description: repo.description || "",
    url: repo.url,
    language: repo.primaryLanguage?.name || "",
    languageColor: repo.primaryLanguage?.color || "",
    tags: (repo.repositoryTopics?.nodes || []).map((node) => node.topic.name),
    stars: repo.stargazerCount,
    forks: repo.forkCount,
    pushedAt: repo.pushedAt,
  };
}

const projects = (user.pinnedItems.nodes || []).filter(Boolean).map(mapProject);

// Credly has no public unauthenticated badge API (badge .json returns an
// error and the badge page is JS-rendered), so try it and fall back to the
// config entry, labelled as such, rather than inventing values.
async function fetchCertification(cert) {
  try {
    const res = await fetch(`${cert.url}.json`, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(10000),
    });
    if (res.ok) {
      const body = await res.json();
      const badge = body.data || body;
      const template = badge.badge_template || badge.badgeTemplate || {};
      const name = template.name || badge.name;
      if (name) {
        const expires = badge.expires_at || badge.expiresAt;
        return {
          name,
          detail: cert.detail || "",
          valid: expires
            ? `Valid until ${new Date(expires).toLocaleDateString("en-GB", {
                day: "numeric",
                month: "short",
                year: "numeric",
                timeZone: "UTC",
              })}`
            : cert.valid || "",
          url: cert.url,
          source: "credly",
        };
      }
    }
  } catch {
    // fall through to config fallback
  }
  return { ...cert, source: "config-fallback" };
}

const certifications = [];
for (const cert of config.certifications || []) {
  certifications.push(await fetchCertification(cert));
}

const data = {
  fetchedAt: new Date().toISOString(),
  username: user.login,
  profile: {
    name: user.name,
    location: user.location,
    bio: user.bio,
    websiteUrl: user.websiteUrl,
    twitterUsername: user.twitterUsername,
  },
  followers: user.followers.totalCount,
  following: user.following.totalCount,
  repos: user.repositories.totalCount,
  stars,
  pullRequests: user.pullRequests.totalCount,
  issues: user.issues.totalCount,
  commitsPastYear: user.contributionsCollection.totalCommitContributions,
  totalContributions:
    user.contributionsCollection.contributionCalendar.totalContributions,
  calendar,
  languages: [...languageSizes.values()].sort((a, b) => b.size - a.size),
  projects,
  certifications,
};

await mkdir(path.join(root, "profile/data"), { recursive: true });
await writeFile(
  path.join(root, "profile/data/github.json"),
  JSON.stringify(data, null, 2) + "\n",
);
console.log(
  `Fetched GitHub data for ${data.username}: ${data.totalContributions} contributions, ${data.repos} repos, ${projects.length} pinned projects.`,
);

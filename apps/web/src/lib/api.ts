import Cookies from "js-cookie";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001";
const TOKEN_COOKIE = "aios_token";

export function getToken(): string | undefined {
  return Cookies.get(TOKEN_COOKIE);
}

export function setToken(token: string) {
  Cookies.set(TOKEN_COOKIE, token, { expires: 30 });
}

export function clearToken() {
  Cookies.remove(TOKEN_COOKIE);
}

interface DecodedToken {
  sub?: string;
  email?: string;
  workspaceId?: string;
}

export function decodeToken(): DecodedToken | null {
  const token = getToken();
  if (!token) return null;
  try {
    return JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
  } catch {
    return null;
  }
}

export function getCurrentUserId(): string | null {
  return decodeToken()?.sub ?? null;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}/api${path}`, {
    ...options,
    headers: { ...headers, ...(options.headers as Record<string, string> | undefined) },
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ message: res.statusText }));
    throw new Error(err.message || "Request failed");
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

export interface OpportunityScore {
  demand: number;
  competition: number;
  profitability: number;
  easeOfImplementation: number;
  aiReadiness: number;
  recurringRevenue: number;
  scalability: number;
  marketGrowth: number;
  urgency: number;
  salesDifficulty: number;
  totalScore: number;
}

export interface ServicePackage {
  name: string;
  description: string;
  targetIndustry: string;
  pricing: string;
  pitch: string;
  coldEmail: string;
  deliverables: string[];
}

export interface Signal {
  source: string;
  url: string;
  title: string;
  content: string;
}

export interface Company {
  id: string;
  name: string;
  domain: string | null;
  aiMaturityScore: number | null;
  lastAnalyzedAt: string | null;
  createdAt: string;
}

export interface Opportunity {
  id: string;
  problemSummary: string;
  businessImpact: string;
  rootCause: string;
  currentProcess: string;
  recommendedSolution: string;
  recommendedLLM: string;
  recommendedTools: string[];
  complexity: string;
  estDevTime: string;
  status: "NEW" | "INTERESTED" | "NOT_INTERESTED";
  createdAt: string;
  score: OpportunityScore | null;
  servicePackage: ServicePackage | null;
  signal: Signal | null;
  company: Company | null;
  roadmap?: { id: string } | null;
}

export interface RoadmapResource {
  id: string;
  title: string;
  type: "ARTICLE" | "DOCUMENTATION" | "COURSE" | "TUTORIAL" | "YOUTUBE";
  searchQuery: string;
  url: string;
  saved: boolean;
}

export interface RoadmapMilestone {
  id: string;
  order: number;
  title: string;
  description: string;
  estimatedTime: string;
  exercises: string[];
  completed: boolean;
  resources: RoadmapResource[];
}

export interface LearningRoadmap {
  id: string;
  overallSummary: string;
  estimatedTimeToProficiency: string;
  monetizationGuidance: string;
  careerPaths: string[];
  businessIdeas: string[];
  milestones: RoadmapMilestone[];
  resources: RoadmapResource[];
}

export interface NextStepsResult {
  nextMilestone: (RoadmapMilestone & { resources: RoadmapResource[] }) | null;
  relatedOpportunities: Opportunity[];
}

export interface WorkflowConfig {
  generateServicePackages: boolean;
  minScoreThreshold: number;
  allowedComplexity: string[];
}

export interface AnalyticsSummary {
  funnel: { NEW: number; INTERESTED: number; NOT_INTERESTED: number };
  avgScore: number;
  topScore: number;
  interestedPackages: { id: string; name: string; pricing: string; opportunityId: string }[];
  signals7d: number;
  signals30d: number;
}

export interface WeeklyReport {
  since: string;
  newOpportunitiesCount: number;
  topOpportunities: Opportunity[];
  runs: ResearchRun[];
}

export interface CommunityAuthor {
  id: string;
  name: string;
}

export interface CommunityPost {
  id: string;
  body: string;
  createdAt: string;
  author: CommunityAuthor;
  _count: { comments: number; likes: number };
  likedByMe: boolean;
}

export interface CommunityComment {
  id: string;
  body: string;
  createdAt: string;
  author: CommunityAuthor;
  _count: { likes: number };
}

export interface CursorPage<T> {
  items: T[];
  nextCursor: string | null;
}

export interface ResearchRun {
  id: string;
  trigger: string;
  status: "PENDING" | "RUNNING" | "COMPLETED" | "FAILED";
  targetCompany: string | null;
  startedAt: string;
  finishedAt: string | null;
  error: string | null;
  _count?: { signals: number };
}

export const api = {
  auth: {
    register: (data: { name: string; email: string; password: string }) =>
      request<{ accessToken: string }>("/auth/register", { method: "POST", body: JSON.stringify(data) }),
    login: (data: { email: string; password: string }) =>
      request<{ accessToken: string }>("/auth/login", { method: "POST", body: JSON.stringify(data) }),
  },
  research: {
    run: () => request<{ message: string }>("/research/run", { method: "POST" }),
    listRuns: () => request<ResearchRun[]>("/research/runs"),
    getRun: (id: string) => request<ResearchRun>(`/research/runs/${id}`),
    deleteRun: (id: string) => request<{ message: string }>(`/research/runs/${id}`, { method: "DELETE" }),
  },
  opportunities: {
    list: (status?: string) => request<Opportunity[]>(`/opportunities${status ? `?status=${status}` : ""}`),
    get: (id: string) => request<Opportunity>(`/opportunities/${id}`),
    updateStatus: (id: string, status: "INTERESTED" | "NOT_INTERESTED" | "NEW") =>
      request<Opportunity>(`/opportunities/${id}`, { method: "PATCH", body: JSON.stringify({ status }) }),
    delete: (id: string) => request<{ message: string }>(`/opportunities/${id}`, { method: "DELETE" }),
    bulkDelete: (ids: string[]) =>
      request<{ message: string; count: number }>("/opportunities/bulk-delete", {
        method: "POST",
        body: JSON.stringify({ ids }),
      }),
    deleteAll: () => request<{ message: string; count: number }>("/opportunities/all", { method: "DELETE" }),
  },
  companies: {
    analyze: (name: string) => request<{ message: string }>("/companies/analyze", { method: "POST", body: JSON.stringify({ name }) }),
    list: () => request<Company[]>("/companies"),
    get: (id: string) => request<Company & { opportunities: Opportunity[] }>(`/companies/${id}`),
  },
  settings: {
    getSchedule: () => request<{ cadence: string; enabled: boolean }>("/settings/schedule"),
    updateSchedule: (data: { cadence: string; enabled: boolean }) =>
      request("/settings/schedule", { method: "PUT", body: JSON.stringify(data) }),
    getWorkflow: () => request<WorkflowConfig>("/settings/workflow"),
    updateWorkflow: (data: WorkflowConfig) =>
      request<WorkflowConfig>("/settings/workflow", { method: "PUT", body: JSON.stringify(data) }),
  },
  roadmap: {
    get: (opportunityId: string) => request<LearningRoadmap | null>(`/opportunities/${opportunityId}/roadmap`),
    generate: (opportunityId: string) =>
      request<LearningRoadmap>(`/opportunities/${opportunityId}/roadmap`, { method: "POST" }),
    toggleMilestone: (id: string, completed: boolean) =>
      request<RoadmapMilestone>(`/roadmap/milestones/${id}`, { method: "PATCH", body: JSON.stringify({ completed }) }),
    toggleResource: (id: string, saved: boolean) =>
      request<RoadmapResource>(`/roadmap/resources/${id}`, { method: "PATCH", body: JSON.stringify({ saved }) }),
    nextSteps: (opportunityId: string) => request<NextStepsResult>(`/opportunities/${opportunityId}/roadmap/next-steps`),
  },
  analytics: {
    summary: () => request<AnalyticsSummary>("/analytics/summary"),
  },
  reports: {
    weekly: () => request<WeeklyReport>("/reports/weekly"),
  },
  community: {
    listPosts: (cursor?: string) =>
      request<CursorPage<CommunityPost>>(`/community/posts${cursor ? `?cursor=${cursor}` : ""}`),
    createPost: (body: string) =>
      request<CommunityPost>("/community/posts", { method: "POST", body: JSON.stringify({ body }) }),
    deletePost: (id: string) => request<{ message: string }>(`/community/posts/${id}`, { method: "DELETE" }),
    listComments: (postId: string) => request<CursorPage<CommunityComment>>(`/community/posts/${postId}/comments`),
    createComment: (postId: string, body: string) =>
      request<CommunityComment>(`/community/posts/${postId}/comments`, { method: "POST", body: JSON.stringify({ body }) }),
    deleteComment: (id: string) => request<{ message: string }>(`/community/comments/${id}`, { method: "DELETE" }),
    likePost: (id: string) => request<{ liked: boolean }>(`/community/posts/${id}/like`, { method: "POST" }),
    unlikePost: (id: string) => request<{ liked: boolean }>(`/community/posts/${id}/like`, { method: "DELETE" }),
    likeComment: (id: string) => request<{ liked: boolean }>(`/community/comments/${id}/like`, { method: "POST" }),
    unlikeComment: (id: string) => request<{ liked: boolean }>(`/community/comments/${id}/like`, { method: "DELETE" }),
  },
};

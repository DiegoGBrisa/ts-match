import { isMatching, P, type InferPattern } from 'ts-match-stable'

/**
 * Shapes of the `gh api` responses `pr:watch` reads, as ts-match patterns. Object patterns check
 * only the keys they name, so extra fields are ignored. GitHub sends null for a missing value.
 */

const NULLABLE_STRING = P.optional(P.union(P.string, P.null))
const NULLABLE_NUMBER = P.optional(P.union(P.number, P.null))
const ACTOR = P.optional(P.union({ __typename: P.string, login: P.string }, P.null))
const PAGE_INFO = { endCursor: NULLABLE_STRING, hasNextPage: P.boolean }
const REACTION_GROUPS = P.optional(
  P.union(
    P.array({ content: P.string, reactors: { nodes: P.array(P.union(P.null, { login: P.optional(P.string) })) } }),
    P.null,
  ),
)

const THREAD = {
  comments: {
    nodes: P.array({ author: ACTOR, body: P.string, createdAt: P.string, databaseId: P.number, url: P.string }),
  },
  id: P.string,
  isOutdated: P.boolean,
  isResolved: P.boolean,
  line: NULLABLE_NUMBER,
  path: P.string,
}
const COMMENT = {
  author: ACTOR,
  body: P.string,
  createdAt: P.string,
  databaseId: P.number,
  reactionGroups: REACTION_GROUPS,
  updatedAt: P.string,
  url: P.string,
}
const REVIEW = {
  author: ACTOR,
  body: P.string,
  commit: P.optional(P.union({ oid: P.string }, P.null)),
  databaseId: P.number,
  state: P.string,
  submittedAt: NULLABLE_STRING,
  url: P.string,
}
const CHECK_RUN = {
  conclusion: NULLABLE_STRING,
  databaseId: P.number,
  detailsUrl: NULLABLE_STRING,
  isRequired: P.boolean,
  name: P.string,
  status: P.string,
}
const CHECK_SUITE = {
  app: P.optional(P.union({ slug: P.string }, P.null)),
  // A node is null when GitHub lists a check run it cannot return yet: seen just after a push.
  checkRuns: P.optional(P.union({ nodes: P.array(P.union(CHECK_RUN, P.null)) }, P.null)),
  workflowRun: P.optional(P.union({ databaseId: P.number, workflow: { name: P.string } }, P.null)),
}
const STATUS_CONTEXT = { context: P.string, isRequired: P.boolean, state: P.string, targetUrl: NULLABLE_STRING }

export const HEAD_COMMIT = {
  checkSuites: P.optional(P.union({ nodes: P.array(CHECK_SUITE) }, P.null)),
  oid: P.string,
  status: P.optional(P.union({ contexts: P.array(STATUS_CONTEXT) }, P.null)),
}

const THREAD_CONNECTION = { nodes: P.array(THREAD), pageInfo: PAGE_INFO }
const COMMENT_CONNECTION = { nodes: P.array(COMMENT), pageInfo: PAGE_INFO }
const REVIEW_CONNECTION = { nodes: P.array(REVIEW), pageInfo: PAGE_INFO }

const SNAPSHOT = {
  repository: {
    pullRequest: {
      comments: COMMENT_CONNECTION,
      commits: { nodes: P.array({ commit: HEAD_COMMIT }) },
      headRefOid: P.string,
      isDraft: P.boolean,
      number: P.number,
      reactionGroups: REACTION_GROUPS,
      reviewDecision: NULLABLE_STRING,
      reviewRequests: {
        nodes: P.array({
          requestedReviewer: P.optional(P.union({ __typename: P.string, login: P.optional(P.string) }, P.null)),
        }),
      },
      reviewThreads: THREAD_CONNECTION,
      reviews: REVIEW_CONNECTION,
      state: P.string,
      url: P.string,
    },
  },
  viewer: { login: P.string },
}

/**
 * `GET /repos/{owner}/{repo}/commits/{sha}/check-runs` with `--paginate --slurp`: one entry per page.
 * Read over REST because GraphQL charges for annotations per check run (51 points a poll, not 1).
 */
const REST_CHECK_RUN_PAGES = P.array({
  check_runs: P.array({
    conclusion: NULLABLE_STRING,
    html_url: NULLABLE_STRING,
    id: P.number,
    name: P.string,
    output: { annotations_count: P.number },
    status: P.string,
  }),
})

/** `GET /repos/{owner}/{repo}/check-runs/{id}/annotations`, slurped: one array per page. */
const REST_ANNOTATION_PAGES = P.array(
  P.array({
    annotation_level: NULLABLE_STRING,
    message: P.string,
    path: P.string,
    start_line: NULLABLE_NUMBER,
  }),
)

export type HeadCommit = InferPattern<typeof HEAD_COMMIT>
export type Snapshot = InferPattern<typeof SNAPSHOT>
export type ThreadNode = InferPattern<typeof THREAD>
export type CommentNode = InferPattern<typeof COMMENT>
export type ReviewNode = InferPattern<typeof REVIEW>
export type PageInfo = InferPattern<typeof PAGE_INFO>
export type ReactionGroups = InferPattern<typeof REACTION_GROUPS>

/** Follow-up pages of each PR connection, keyed by the connection name. */
const THREAD_PAGE = { repository: { pullRequest: P.record(P.string, THREAD_CONNECTION) } }
const COMMENT_PAGE = { repository: { pullRequest: P.record(P.string, COMMENT_CONNECTION) } }
const REVIEW_PAGE = { repository: { pullRequest: P.record(P.string, REVIEW_CONNECTION) } }

/** A guard named by its pattern's type. `isMatching`'s own return type is not exported (TS2883). */
type Guard<T> = (value: unknown) => value is T

export const isHeadCommit: Guard<HeadCommit> = isMatching(HEAD_COMMIT)
export const isSnapshot: Guard<Snapshot> = isMatching(SNAPSHOT)
export const isRestCheckRunPages: Guard<InferPattern<typeof REST_CHECK_RUN_PAGES>> = isMatching(REST_CHECK_RUN_PAGES)
export const isRestAnnotationPages: Guard<InferPattern<typeof REST_ANNOTATION_PAGES>> =
  isMatching(REST_ANNOTATION_PAGES)
export const isThreadPage: Guard<InferPattern<typeof THREAD_PAGE>> = isMatching(THREAD_PAGE)
export const isCommentPage: Guard<InferPattern<typeof COMMENT_PAGE>> = isMatching(COMMENT_PAGE)
export const isReviewPage: Guard<InferPattern<typeof REVIEW_PAGE>> = isMatching(REVIEW_PAGE)

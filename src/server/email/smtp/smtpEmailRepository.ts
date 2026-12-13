import { and, desc, eq, gte, isNull, lt, ne, notExists } from "drizzle-orm";
import { db } from "@/db";
import {
  accountDeletionRequests,
  gscConnections,
  member,
  projects,
  rankCheckRuns,
  rankSnapshots,
  rankTrackingConfigs,
  user,
} from "@/db/schema";
import { connectorIsMember } from "@/server/features/google/connectorIsMember";

/** The organization's members and their email addresses, minus people whose
 *  account is being deleted (sign-in is blocked while a deletion is pending). */
async function listOrganizationMembers(organizationId: string) {
  return db
    .select({
      userId: member.userId,
      role: member.role,
      email: user.email,
    })
    .from(member)
    .innerJoin(user, eq(user.id, member.userId))
    .where(
      and(
        eq(member.organizationId, organizationId),
        notExists(
          db
            .select({ userId: accountDeletionRequests.userId })
            .from(accountDeletionRequests)
            .where(eq(accountDeletionRequests.userId, user.id)),
        ),
      ),
    );
}

/** Every live project with a working Search Console connection. */
async function listSearchConsoleProjects() {
  return db
    .select({
      id: projects.id,
      name: projects.name,
      organizationId: projects.organizationId,
    })
    .from(gscConnections)
    .innerJoin(projects, eq(projects.id, gscConnections.projectId))
    .where(
      and(
        eq(projects.organizationId, gscConnections.organizationId),
        isNull(projects.archivedAt),
        await connectorIsMember(gscConnections),
      ),
    );
}

/** Full (not subset) runs completed since `since` (ISO) on active trackers
 *  that check on a schedule, oldest first. */
async function listCompletedRunsSince(since: string) {
  return db
    .select({
      runId: rankCheckRuns.id,
      configId: rankCheckRuns.configId,
      completedAt: rankCheckRuns.completedAt,
      domain: rankTrackingConfigs.domain,
      serpDepth: rankTrackingConfigs.serpDepth,
      projectId: projects.id,
      projectName: projects.name,
      organizationId: projects.organizationId,
    })
    .from(rankCheckRuns)
    .innerJoin(
      rankTrackingConfigs,
      eq(rankTrackingConfigs.id, rankCheckRuns.configId),
    )
    .innerJoin(projects, eq(projects.id, rankCheckRuns.projectId))
    .where(
      and(
        eq(rankCheckRuns.status, "completed"),
        eq(rankCheckRuns.isSubsetRun, false),
        gte(rankCheckRuns.completedAt, since),
        eq(rankTrackingConfigs.isActive, true),
        ne(rankTrackingConfigs.scheduleInterval, "manual"),
        isNull(projects.archivedAt),
      ),
    )
    .orderBy(rankCheckRuns.completedAt);
}

/** The run before `completedAt`: the latest completed full run of the config. */
async function getPreviousRunId(configId: string, completedAt: string) {
  const [row] = await db
    .select({ id: rankCheckRuns.id })
    .from(rankCheckRuns)
    .where(
      and(
        eq(rankCheckRuns.configId, configId),
        eq(rankCheckRuns.status, "completed"),
        eq(rankCheckRuns.isSubsetRun, false),
        lt(rankCheckRuns.completedAt, completedAt),
      ),
    )
    .orderBy(desc(rankCheckRuns.completedAt))
    .limit(1);
  return row?.id ?? null;
}

async function listRunPositions(runId: string) {
  return db
    .select({
      trackingKeywordId: rankSnapshots.trackingKeywordId,
      keyword: rankSnapshots.keyword,
      device: rankSnapshots.device,
      position: rankSnapshots.position,
    })
    .from(rankSnapshots)
    .where(eq(rankSnapshots.runId, runId));
}

export const SmtpEmailRepository = {
  listOrganizationMembers,
  listSearchConsoleProjects,
  listCompletedRunsSince,
  getPreviousRunId,
  listRunPositions,
};

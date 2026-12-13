import { SmtpEmailRepository } from "@/server/email/smtp/smtpEmailRepository";
import { getAccessibleProject } from "@/server/features/projects/services/projects";
import { isGuestEmail } from "@/shared/guest-account";

/** Email addresses of everyone who may open the project: owners and admins,
 *  plus members it was picked for. Guests have no real address. */
export async function listProjectRecipients(project: {
  id: string;
  organizationId: string;
}) {
  const emails = new Set<string>();
  for (const row of await SmtpEmailRepository.listOrganizationMembers(
    project.organizationId,
  )) {
    if (isGuestEmail(row.email)) continue;
    const accessible = await getAccessibleProject(
      {
        userId: row.userId,
        organizationId: project.organizationId,
        role: row.role,
      },
      project.id,
    );
    if (accessible) emails.add(row.email);
  }
  return [...emails];
}

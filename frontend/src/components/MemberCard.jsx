import { StatePill } from "./StatePill";

export function MemberCard({ user, libraryName, activeLoansCount, maxLoans }) {
  return (
    <section className="member-card" aria-label="Library member card">
      <div className="member-card-head">
        <div>
          <div className="member-card-lib">{libraryName}</div>
          <div className="member-card-name">{user.full_name}</div>
        </div>
        <StatePill tone={user.is_active ? "in" : "danger"}>
          {user.is_active ? "Valid" : "Suspended"}
        </StatePill>
      </div>

      <div className="member-card-foot">
        <div>
          <div className="mono">{user.card_number}</div>
          {user.student_id ? (
            <div className="mono">Student ID {user.student_id}</div>
          ) : (
            <div>Staff account</div>
          )}
        </div>
        <div className="mono">
          {activeLoansCount} / {maxLoans} borrowed
        </div>
      </div>
    </section>
  );
}

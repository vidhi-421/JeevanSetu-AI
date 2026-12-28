<<<<<<< HEAD
"""Initial schema: all 11 normalized tables with PostGIS geography and GiST indexes.

Revision ID: 0001_initial_schema
Revises:
Create Date: 2026-12-26 20:15:00
=======
"""Initial schema for all 15 JeevanSetu AI tables (PostgreSQL + PostGIS / SQLite).

Revision ID: 0001_initial_schema
Revises:
Create Date: 2026-12-26
>>>>>>> 2c62101e3b139eecf475a0716f793db2cec9520f
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

from app.core.database import GUID, GeoPoint, PortableJSON

revision: str = "0001_initial_schema"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    bind = op.get_bind()
<<<<<<< HEAD
    is_postgres = bind.dialect.name == "postgresql"

    if is_postgres:
        op.execute("CREATE EXTENSION IF NOT EXISTS postgis")
=======
    is_pg = bind.dialect.name == "postgresql"
    if is_pg:
        op.execute(sa.text("CREATE EXTENSION IF NOT EXISTS postgis"))
>>>>>>> 2c62101e3b139eecf475a0716f793db2cec9520f

    op.create_table(
        "users",
        sa.Column("id", GUID(), primary_key=True, nullable=False),
        sa.Column("full_name", sa.String(120), nullable=False),
        sa.Column("email", sa.String(255), nullable=False),
        sa.Column("phone", sa.String(32), nullable=True),
        sa.Column("password_hash", sa.String(255), nullable=False),
<<<<<<< HEAD
        sa.Column("role", sa.String(32), nullable=False, server_default="CITIZEN"),
        sa.Column("preferred_language", sa.String(16), nullable=False, server_default="en"),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
=======
        sa.Column("role", sa.String(32), nullable=False),
        sa.Column("preferred_language", sa.String(16), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False),
>>>>>>> 2c62101e3b139eecf475a0716f793db2cec9520f
        sa.Column("last_login_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_users_email", "users", ["email"], unique=True)
    op.create_index("ix_users_role", "users", ["role"])

    op.create_table(
        "refresh_tokens",
        sa.Column("id", GUID(), primary_key=True, nullable=False),
        sa.Column("user_id", GUID(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("token_jti", sa.String(64), nullable=False),
<<<<<<< HEAD
        sa.Column("token_hash", sa.String(128), nullable=False),
=======
        sa.Column("token_hash", sa.String(128), nullable=False, unique=True),
>>>>>>> 2c62101e3b139eecf475a0716f793db2cec9520f
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("user_agent", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_refresh_tokens_user_id", "refresh_tokens", ["user_id"])
    op.create_index("ix_refresh_tokens_token_jti", "refresh_tokens", ["token_jti"], unique=True)
<<<<<<< HEAD
    op.create_index("ix_refresh_tokens_token_hash", "refresh_tokens", ["token_hash"], unique=True)
=======
>>>>>>> 2c62101e3b139eecf475a0716f793db2cec9520f
    op.create_index("ix_refresh_tokens_user_expires", "refresh_tokens", ["user_id", "expires_at"])

    op.create_table(
        "rescue_teams",
        sa.Column("id", GUID(), primary_key=True, nullable=False),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("leader_name", sa.String(120), nullable=False),
        sa.Column("leader_user_id", GUID(), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True, unique=True),
        sa.Column("contact_phone", sa.String(32), nullable=False),
        sa.Column("contact_email", sa.String(255), nullable=True),
<<<<<<< HEAD
        sa.Column("team_size", sa.Integer(), nullable=False, server_default="4"),
        sa.Column("availability_status", sa.String(24), nullable=False, server_default="AVAILABLE"),
=======
        sa.Column("team_size", sa.Integer(), nullable=False),
        sa.Column("availability_status", sa.String(24), nullable=False),
>>>>>>> 2c62101e3b139eecf475a0716f793db2cec9520f
        sa.Column("current_latitude", sa.Float(), nullable=True),
        sa.Column("current_longitude", sa.Float(), nullable=True),
        sa.Column("geom", GeoPoint(), nullable=True),
        sa.Column("base_location", sa.String(255), nullable=True),
        sa.Column("equipment", PortableJSON(), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_rescue_teams_name", "rescue_teams", ["name"], unique=True)
    op.create_index("ix_rescue_teams_availability_status", "rescue_teams", ["availability_status"])
<<<<<<< HEAD
    if is_postgres:
        op.execute("CREATE INDEX ix_rescue_teams_geom_gist ON rescue_teams USING GIST (geom)")
=======
    if is_pg:
        op.create_index("ix_rescue_teams_geom_gist", "rescue_teams", ["geom"], postgresql_using="gist")
>>>>>>> 2c62101e3b139eecf475a0716f793db2cec9520f

    op.create_table(
        "incidents",
        sa.Column("id", GUID(), primary_key=True, nullable=False),
        sa.Column("reporter_id", GUID(), sa.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("title", sa.String(200), nullable=False),
        sa.Column("original_description", sa.Text(), nullable=False),
<<<<<<< HEAD
        sa.Column("original_language", sa.String(16), nullable=False, server_default="en"),
=======
        sa.Column("original_language", sa.String(16), nullable=False),
>>>>>>> 2c62101e3b139eecf475a0716f793db2cec9520f
        sa.Column("translated_description", sa.Text(), nullable=True),
        sa.Column("ai_summary", sa.Text(), nullable=True),
        sa.Column("ai_extraction_data", PortableJSON(), nullable=True),
        sa.Column("ai_confidence", sa.Float(), nullable=True),
<<<<<<< HEAD
        sa.Column("ai_processing_status", sa.String(32), nullable=False, server_default="PENDING"),
        sa.Column("ai_processing_error", sa.Text(), nullable=True),
        sa.Column("is_simulated", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("category", sa.String(40), nullable=False, server_default="OTHER"),
=======
        sa.Column("ai_processing_status", sa.String(32), nullable=False),
        sa.Column("ai_processing_error", sa.Text(), nullable=True),
        sa.Column("is_simulated", sa.Boolean(), nullable=False),
        sa.Column("category", sa.String(40), nullable=False),
>>>>>>> 2c62101e3b139eecf475a0716f793db2cec9520f
        sa.Column("people_affected", sa.Integer(), nullable=True),
        sa.Column("people_trapped", sa.Integer(), nullable=True),
        sa.Column("injuries_reported", sa.Boolean(), nullable=True),
        sa.Column("medical_assistance_required", sa.Boolean(), nullable=True),
        sa.Column("vulnerable_groups", PortableJSON(), nullable=True),
        sa.Column("missing_information", PortableJSON(), nullable=True),
        sa.Column("contact_name", sa.String(120), nullable=True),
        sa.Column("contact_phone", sa.String(32), nullable=True),
        sa.Column("latitude", sa.Float(), nullable=False),
        sa.Column("longitude", sa.Float(), nullable=False),
        sa.Column("geom", GeoPoint(), nullable=True),
        sa.Column("location_description", sa.String(300), nullable=True),
        sa.Column("reported_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("recommended_priority", sa.String(16), nullable=True),
        sa.Column("priority_score", sa.Integer(), nullable=True),
        sa.Column("priority_explanation", PortableJSON(), nullable=True),
        sa.Column("verified_priority", sa.String(16), nullable=True),
        sa.Column("priority_override_reason", sa.Text(), nullable=True),
<<<<<<< HEAD
        sa.Column("verification_status", sa.String(24), nullable=False, server_default="PENDING"),
        sa.Column("verified_by_id", GUID(), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("verified_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("rejection_reason", sa.Text(), nullable=True),
        sa.Column("status", sa.String(32), nullable=False, server_default="REPORTED"),
=======
        sa.Column("verification_status", sa.String(24), nullable=False),
        sa.Column("verified_by_id", GUID(), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("verified_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("rejection_reason", sa.Text(), nullable=True),
        sa.Column("status", sa.String(32), nullable=False),
>>>>>>> 2c62101e3b139eecf475a0716f793db2cec9520f
        sa.Column("assigned_team_id", GUID(), sa.ForeignKey("rescue_teams.id", ondelete="SET NULL"), nullable=True),
        sa.Column("image_attachments", PortableJSON(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_incidents_reporter_id", "incidents", ["reporter_id"])
    op.create_index("ix_incidents_category", "incidents", ["category"])
    op.create_index("ix_incidents_latitude", "incidents", ["latitude"])
    op.create_index("ix_incidents_longitude", "incidents", ["longitude"])
    op.create_index("ix_incidents_lat_lon", "incidents", ["latitude", "longitude"])
    op.create_index("ix_incidents_reported_at", "incidents", ["reported_at"])
    op.create_index("ix_incidents_recommended_priority", "incidents", ["recommended_priority"])
    op.create_index("ix_incidents_verified_priority", "incidents", ["verified_priority"])
    op.create_index("ix_incidents_verification_status", "incidents", ["verification_status"])
    op.create_index("ix_incidents_status", "incidents", ["status"])
    op.create_index("ix_incidents_status_priority", "incidents", ["status", "recommended_priority"])
    op.create_index("ix_incidents_assigned_team_id", "incidents", ["assigned_team_id"])
<<<<<<< HEAD
    if is_postgres:
        op.execute("CREATE INDEX ix_incidents_geom_gist ON incidents USING GIST (geom)")
=======
    if is_pg:
        op.create_index("ix_incidents_geom_gist", "incidents", ["geom"], postgresql_using="gist")
>>>>>>> 2c62101e3b139eecf475a0716f793db2cec9520f

    op.create_table(
        "incident_updates",
        sa.Column("id", GUID(), primary_key=True, nullable=False),
        sa.Column("incident_id", GUID(), sa.ForeignKey("incidents.id", ondelete="CASCADE"), nullable=False),
        sa.Column("previous_status", sa.String(32), nullable=True),
        sa.Column("new_status", sa.String(32), nullable=False),
        sa.Column("updated_by_id", GUID(), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("remarks", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_incident_updates_incident_id", "incident_updates", ["incident_id"])
    op.create_index("ix_incident_updates_created_at", "incident_updates", ["created_at"])

    op.create_table(
<<<<<<< HEAD
        "potential_duplicates",
        sa.Column("id", GUID(), primary_key=True, nullable=False),
        sa.Column("incident_id", GUID(), sa.ForeignKey("incidents.id", ondelete="CASCADE"), nullable=False),
        sa.Column("candidate_incident_id", GUID(), sa.ForeignKey("incidents.id", ondelete="CASCADE"), nullable=False),
        sa.Column("distance_meters", sa.Float(), nullable=False),
        sa.Column("time_diff_minutes", sa.Float(), nullable=False),
        sa.Column("text_similarity", sa.Float(), nullable=False),
        sa.Column("combined_score", sa.Float(), nullable=False),
        sa.Column("similarity_method", sa.String(64), nullable=False, server_default="tfidf_hybrid"),
        sa.Column("evidence", PortableJSON(), nullable=True),
        sa.Column("review_status", sa.String(32), nullable=False, server_default="PENDING"),
        sa.Column("reviewed_by_id", GUID(), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("review_notes", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("incident_id", "candidate_incident_id", name="uq_duplicate_pair"),
    )
    op.create_index("ix_potential_duplicates_incident_id", "potential_duplicates", ["incident_id"])
    op.create_index("ix_potential_duplicates_candidate_incident_id", "potential_duplicates", ["candidate_incident_id"])
    op.create_index("ix_potential_duplicates_combined_score", "potential_duplicates", ["combined_score"])
    op.create_index("ix_potential_duplicates_review_status", "potential_duplicates", ["review_status"])
    op.create_index("ix_duplicates_status_score", "potential_duplicates", ["review_status", "combined_score"])

    op.create_table(
=======
>>>>>>> 2c62101e3b139eecf475a0716f793db2cec9520f
        "assignments",
        sa.Column("id", GUID(), primary_key=True, nullable=False),
        sa.Column("incident_id", GUID(), sa.ForeignKey("incidents.id", ondelete="CASCADE"), nullable=False),
        sa.Column("team_id", GUID(), sa.ForeignKey("rescue_teams.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("assigned_by_id", GUID(), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
<<<<<<< HEAD
        sa.Column("status", sa.String(32), nullable=False, server_default="ASSIGNED"),
=======
        sa.Column("status", sa.String(32), nullable=False),
>>>>>>> 2c62101e3b139eecf475a0716f793db2cec9520f
        sa.Column("instructions", sa.Text(), nullable=True),
        sa.Column("progress_notes", sa.Text(), nullable=True),
        sa.Column("resource_requests", sa.Text(), nullable=True),
        sa.Column("assigned_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("acknowledged_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_assignments_incident_id", "assignments", ["incident_id"])
    op.create_index("ix_assignments_team_id", "assignments", ["team_id"])
    op.create_index("ix_assignments_status", "assignments", ["status"])
    op.create_index("ix_assignments_team_status", "assignments", ["team_id", "status"])

    op.create_table(
<<<<<<< HEAD
        "resources",
        sa.Column("id", GUID(), primary_key=True, nullable=False),
        sa.Column("name", sa.String(160), nullable=False),
        sa.Column("category", sa.String(40), nullable=False, server_default="DRINKING_WATER"),
        sa.Column("unit", sa.String(32), nullable=False, server_default="units"),
        sa.Column("available_quantity", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("reserved_quantity", sa.Integer(), nullable=False, server_default="0"),
=======
        "potential_duplicates",
        sa.Column("id", GUID(), primary_key=True, nullable=False),
        sa.Column("incident_id", GUID(), sa.ForeignKey("incidents.id", ondelete="CASCADE"), nullable=False),
        sa.Column("candidate_incident_id", GUID(), sa.ForeignKey("incidents.id", ondelete="CASCADE"), nullable=False),
        sa.Column("distance_meters", sa.Float(), nullable=False),
        sa.Column("time_diff_minutes", sa.Float(), nullable=False),
        sa.Column("text_similarity", sa.Float(), nullable=False),
        sa.Column("combined_score", sa.Float(), nullable=False),
        sa.Column("similarity_method", sa.String(64), nullable=False),
        sa.Column("evidence", PortableJSON(), nullable=True),
        sa.Column("review_status", sa.String(32), nullable=False),
        sa.Column("reviewed_by_id", GUID(), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("review_notes", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("incident_id", "candidate_incident_id", name="uq_duplicate_pair"),
    )
    op.create_index("ix_potential_duplicates_incident_id", "potential_duplicates", ["incident_id"])
    op.create_index("ix_potential_duplicates_candidate_incident_id", "potential_duplicates", ["candidate_incident_id"])
    op.create_index("ix_potential_duplicates_combined_score", "potential_duplicates", ["combined_score"])
    op.create_index("ix_potential_duplicates_review_status", "potential_duplicates", ["review_status"])
    op.create_index("ix_duplicates_status_score", "potential_duplicates", ["review_status", "combined_score"])

    op.create_table(
        "resources",
        sa.Column("id", GUID(), primary_key=True, nullable=False),
        sa.Column("name", sa.String(160), nullable=False),
        sa.Column("category", sa.String(40), nullable=False),
        sa.Column("unit", sa.String(32), nullable=False),
        sa.Column("available_quantity", sa.Integer(), nullable=False),
        sa.Column("reserved_quantity", sa.Integer(), nullable=False),
>>>>>>> 2c62101e3b139eecf475a0716f793db2cec9520f
        sa.Column("storage_location", sa.String(255), nullable=False),
        sa.Column("latitude", sa.Float(), nullable=True),
        sa.Column("longitude", sa.Float(), nullable=True),
        sa.Column("geom", GeoPoint(), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
<<<<<<< HEAD
        sa.CheckConstraint("available_quantity >= 0", name="ck_resources_available_nonneg"),
        sa.CheckConstraint("reserved_quantity >= 0", name="ck_resources_reserved_nonneg"),
    )
    op.create_index("ix_resources_name", "resources", ["name"])
    op.create_index("ix_resources_category", "resources", ["category"])
    if is_postgres:
        op.execute("CREATE INDEX ix_resources_geom_gist ON resources USING GIST (geom)")
=======
    )
    op.create_index("ix_resources_name", "resources", ["name"])
    op.create_index("ix_resources_category", "resources", ["category"])
    if is_pg:
        op.create_index("ix_resources_geom_gist", "resources", ["geom"], postgresql_using="gist")
>>>>>>> 2c62101e3b139eecf475a0716f793db2cec9520f

    op.create_table(
        "resource_allocations",
        sa.Column("id", GUID(), primary_key=True, nullable=False),
        sa.Column("resource_id", GUID(), sa.ForeignKey("resources.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("incident_id", GUID(), sa.ForeignKey("incidents.id", ondelete="SET NULL"), nullable=True),
        sa.Column("team_id", GUID(), sa.ForeignKey("rescue_teams.id", ondelete="SET NULL"), nullable=True),
        sa.Column("allocated_by_id", GUID(), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("quantity", sa.Integer(), nullable=False),
<<<<<<< HEAD
        sa.Column("status", sa.String(24), nullable=False, server_default="RESERVED"),
=======
        sa.Column("status", sa.String(24), nullable=False),
>>>>>>> 2c62101e3b139eecf475a0716f793db2cec9520f
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("allocated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
<<<<<<< HEAD
        sa.CheckConstraint("quantity > 0", name="ck_allocation_quantity_pos"),
=======
>>>>>>> 2c62101e3b139eecf475a0716f793db2cec9520f
    )
    op.create_index("ix_resource_allocations_resource_id", "resource_allocations", ["resource_id"])
    op.create_index("ix_resource_allocations_incident_id", "resource_allocations", ["incident_id"])
    op.create_index("ix_resource_allocations_team_id", "resource_allocations", ["team_id"])
    op.create_index("ix_resource_allocations_status", "resource_allocations", ["status"])

    op.create_table(
        "notifications",
        sa.Column("id", GUID(), primary_key=True, nullable=False),
        sa.Column("user_id", GUID(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("event_type", sa.String(64), nullable=False),
        sa.Column("title", sa.String(160), nullable=False),
        sa.Column("message", sa.Text(), nullable=False),
        sa.Column("related_incident_id", GUID(), sa.ForeignKey("incidents.id", ondelete="SET NULL"), nullable=True),
        sa.Column("payload", PortableJSON(), nullable=True),
<<<<<<< HEAD
        sa.Column("is_read", sa.Boolean(), nullable=False, server_default=sa.false()),
=======
        sa.Column("is_read", sa.Boolean(), nullable=False),
>>>>>>> 2c62101e3b139eecf475a0716f793db2cec9520f
        sa.Column("read_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_notifications_user_id", "notifications", ["user_id"])
    op.create_index("ix_notifications_event_type", "notifications", ["event_type"])
    op.create_index("ix_notifications_is_read", "notifications", ["is_read"])
    op.create_index("ix_notifications_created_at", "notifications", ["created_at"])
    op.create_index("ix_notifications_user_unread", "notifications", ["user_id", "is_read", "created_at"])

    op.create_table(
        "audit_logs",
        sa.Column("id", GUID(), primary_key=True, nullable=False),
        sa.Column("actor_id", GUID(), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("action", sa.String(80), nullable=False),
        sa.Column("entity_type", sa.String(64), nullable=False),
        sa.Column("entity_id", sa.String(64), nullable=True),
        sa.Column("details", PortableJSON(), nullable=True),
        sa.Column("ip_address", sa.String(64), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_audit_logs_actor_id", "audit_logs", ["actor_id"])
    op.create_index("ix_audit_logs_action", "audit_logs", ["action"])
    op.create_index("ix_audit_logs_entity_type", "audit_logs", ["entity_type"])
    op.create_index("ix_audit_logs_entity_id", "audit_logs", ["entity_id"])
    op.create_index("ix_audit_logs_created_at", "audit_logs", ["created_at"])

<<<<<<< HEAD

def downgrade() -> None:
=======
    op.create_table(
        "relief_shelters",
        sa.Column("id", GUID(), primary_key=True, nullable=False),
        sa.Column("name", sa.String(160), nullable=False),
        sa.Column("address", sa.String(255), nullable=False),
        sa.Column("district", sa.String(120), nullable=True),
        sa.Column("state", sa.String(120), nullable=True),
        sa.Column("latitude", sa.Float(), nullable=False),
        sa.Column("longitude", sa.Float(), nullable=False),
        sa.Column("capacity", sa.Integer(), nullable=False),
        sa.Column("occupancy", sa.Integer(), nullable=False),
        sa.Column("facilities", sa.Text(), nullable=True),
        sa.Column("contact_phone", sa.String(32), nullable=True),
        sa.Column("status", sa.String(24), nullable=False),
        sa.Column("is_verified", sa.Boolean(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )

    op.create_table(
        "sync_receipts",
        sa.Column("id", GUID(), primary_key=True, nullable=False),
        sa.Column("client_reference", sa.String(80), nullable=False, unique=True),
        sa.Column("user_id", GUID(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("incident_id", GUID(), sa.ForeignKey("incidents.id", ondelete="CASCADE"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )

    op.create_table(
        "conversations",
        sa.Column("id", GUID(), primary_key=True, nullable=False),
        sa.Column("user_id", GUID(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=True),
        sa.Column("language", sa.String(16), nullable=False),
        sa.Column("channel", sa.String(16), nullable=False),
        sa.Column("linked_incident_id", GUID(), sa.ForeignKey("incidents.id", ondelete="SET NULL"), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_conversations_user_id", "conversations", ["user_id"])

    op.create_table(
        "conversation_messages",
        sa.Column("id", GUID(), primary_key=True, nullable=False),
        sa.Column("conversation_id", GUID(), sa.ForeignKey("conversations.id", ondelete="CASCADE"), nullable=False),
        sa.Column("role", sa.String(16), nullable=False),
        sa.Column("channel", sa.String(16), nullable=False),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("meta", PortableJSON(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_conversation_messages_conversation_id", "conversation_messages", ["conversation_id"])


def downgrade() -> None:
    op.drop_table("conversation_messages")
    op.drop_table("conversations")
    op.drop_table("sync_receipts")
    op.drop_table("relief_shelters")
>>>>>>> 2c62101e3b139eecf475a0716f793db2cec9520f
    op.drop_table("audit_logs")
    op.drop_table("notifications")
    op.drop_table("resource_allocations")
    op.drop_table("resources")
<<<<<<< HEAD
    op.drop_table("assignments")
    op.drop_table("potential_duplicates")
=======
    op.drop_table("potential_duplicates")
    op.drop_table("assignments")
>>>>>>> 2c62101e3b139eecf475a0716f793db2cec9520f
    op.drop_table("incident_updates")
    op.drop_table("incidents")
    op.drop_table("rescue_teams")
    op.drop_table("refresh_tokens")
    op.drop_table("users")
<<<<<<< HEAD
=======

>>>>>>> 2c62101e3b139eecf475a0716f793db2cec9520f

"""Request bodies. JSON uses camelCase, matching packages/shared/src/api-types.ts and request-schema.ts."""

from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator
from pydantic.alias_generators import to_camel

Role = Literal["Requester", "Reviewer", "Admin"]
Provider = Literal["simulated", "connection-test", "claude-code", "codex-cli", "gemini-cli", "opencode", "custom"]
Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]
Email = Annotated[
    str, StringConstraints(strip_whitespace=True, to_lower=True, max_length=254, pattern=r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
]
Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)]


class Body(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    def json_dict(self) -> dict:
        return self.model_dump(by_alias=True, exclude_none=True)


# Orgs and members


class CreateOrg(Body):
    name: Name


class CreateInvite(Body):
    email: Email
    role: Role = "Requester"


class UpdateMember(Body):
    role: Role


class Notifications(Body):
    slack_channel: str = Field(max_length=100)
    on_pr_ready: bool
    on_needs_human: bool
    on_every_run: bool


class Budget(Body):
    monthly_limit: float = Field(ge=0, le=1_000_000)
    currency: Literal["USD", "INR"]
    pause_at_limit: bool = True


class UpdateSettings(Body):
    notifications: Notifications | None = None
    budget: Budget | None = None


# Repos


class RepoConnection(Body):
    """Which of the person's own grants the repo comes from; see app/connect.py."""

    host: str = Field(max_length=40)
    connection_id: str = Field(max_length=100)


class CreateRepo(Body):
    id: Annotated[str, StringConstraints(strip_whitespace=True, max_length=200, pattern=r"^[\w.-]+/[\w.-]+$")]
    staging_url: str = Field(max_length=500)  # how the extension knows which repo a page belongs to
    default_branch: str = Field("main", max_length=200)
    connection: RepoConnection | None = None  # set when picked from a code host


class UploadTokens(Body):
    content: str = Field(min_length=1)
    kind: Literal["json", "css"]
    file_name: str = Field("tokens.json", max_length=200)


class TokenIn(Body):
    name: str = Field(min_length=1, max_length=200, pattern=r"^\S(.*\S)?$")
    value: str = Field(min_length=1, max_length=5000)
    type: str | None = Field(None, max_length=50)


class SaveTokens(Body):
    """The whole list, as the person sees it."""

    tokens: list[TokenIn] = Field(max_length=5000)
    base_id: str | None = None  # the version they were editing, so two people can't undo each other
    kind: Literal["json", "css"] | None = None  # with file_name, when the change came from a file
    file_name: str | None = Field(None, max_length=200)

    @model_validator(mode="after")
    def names_are_unique(self):
        if len({t.name for t in self.tokens}) != len(self.tokens):
            raise ValueError("Two tokens have the same name")
        return self


class Limits(Body):
    """None is no limit."""

    max_files: int | None = Field(ge=1)
    max_lines: int | None = Field(ge=1)
    max_tries: int | None = Field(ge=1)
    max_minutes: int | None = Field(ge=1)


class Check(Body):
    id: str
    label: str
    command: str | None = None
    enabled: bool


class Triage(Body):
    guidance: str = Field(max_length=4000)
    triage_model: str
    agent_model: str
    worker_provider: Provider


class UpdateRules(Body):
    allowed_paths: list[str] | None = None
    blocked_paths: list[str] | None = None
    limits: Limits | None = None
    checks: list[Check] | None = None
    triage: Triage | None = None
    agents_md: str | None = Field(None, max_length=100_000)
    agents_md_before: str | None = None  # the text it was changed from, so nobody's writing is overwritten

    def rules_json(self) -> dict:
        """Only what was sent. A limit that's off stays in, as null."""
        rules = self.model_dump(by_alias=True, exclude_none=True, exclude={"agents_md", "agents_md_before"})
        return rules | ({"limits": self.limits.model_dump(by_alias=True)} if self.limits else {})


class UpdateSetup(Body):
    step_id: Literal["github_app", "staging_url"]
    done: bool
    value: str | None = Field(None, max_length=500)


class SourceCheck(Body):
    page_url: str = Field(pattern=r"^https?://", max_length=2000)
    found: bool


# Requests


class Rect(Body):
    x: float
    y: float
    w: float
    h: float


class Nearby(Body):
    text: str = Field(max_length=80)
    source: str


class InnerElement(Body):
    source: str
    tag: str
    text: str | None = Field(None, max_length=200)
    nearby: list[Nearby] | None = Field(None, max_length=5)


class ElementRef(InnerElement):
    component: str | None = None
    selector: str
    rect: Rect
    styles: dict[str, str] | None = None


class TokenChange(Body):
    property: str
    from_: str = Field(alias="from")
    to: str
    is_token: bool = True


class ElementNote(Body):
    kind: Literal["element"]
    text: Text
    element: ElementRef


class BoxNote(Body):
    kind: Literal["box"]
    text: Text
    box: Rect
    elements_inside: list[InnerElement] = Field(max_length=20)


class EditNote(Body):
    kind: Literal["edit"]
    element: ElementRef
    scope: Literal["instance", "component", "class"]
    class_name: str | None = Field(None, min_length=1, max_length=200)
    changes: list[TokenChange] = Field(min_length=1, max_length=20)
    text: str | None = Field(None, max_length=2000)
    preview_screenshot_key: str | None = None

    @model_validator(mode="after")
    def class_scope_names_a_class(self):
        if (self.scope == "class") != (self.class_name is not None):
            raise ValueError("className goes with scope 'class', and only with it")
        return self


class Build(Body):
    sha: str = Field(min_length=7)
    env: str


class Viewport(Body):
    width: float
    height: float
    dpr: float
    theme: Literal["light", "dark"] | None = None


class CreateRequest(Body):
    repo: str
    page_url: str = Field(pattern=r"^https?://", max_length=2000)
    build: Build
    viewport: Viewport
    screenshot_key: str
    annotated_screenshot_key: str | None = None
    token_set_id: str | None = None
    notes: list[Annotated[ElementNote | BoxNote | EditNote, Field(discriminator="kind")]] = Field(
        min_length=1, max_length=10
    )


class Followup(Body):
    text: Text


class Answer(Body):
    question_id: str = Field(max_length=200)
    text: Text


class CreateUpload(Body):
    content_type: Literal["image/png", "image/jpeg"] = "image/png"

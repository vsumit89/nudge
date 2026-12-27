from app.code_hosts.base import Access, CodeHost, CodeHostError, HostRepo, PullRequest
from app.code_hosts.github import Github

HOSTS: dict[str, CodeHost] = {host.id: host for host in (Github(),)}

__all__ = ["HOSTS", "Access", "CodeHost", "CodeHostError", "HostRepo", "PullRequest"]

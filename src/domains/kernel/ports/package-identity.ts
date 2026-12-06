/**
 * The package-identity port (CD22).
 *
 * Dispatch verifies a plugin package's release identity before it launches a
 * Claude host from it or binds a controller to it. Distribution owns the
 * identity files and their verification, and sits above dispatch, so dispatch
 * reads them through this port. Distribution's release-package-identity module
 * provides it when it loads.
 */

export interface VerifiedReleaseIdentity {
  schema_version: string;
  release_version: string;
  release_id: string;
  source_commit: string | null;
  current_package: string;
  package_digests: Record<string, string>;
  native_claude_payload_digest: string;
}

export interface VerifiedNativeClaudeIdentity {
  schema_version: string;
  release_version: string;
  payload_digest: string;
}

export interface PackageIdentityPort {
  /** Throws on any verification failure; ENOENT when the identity file is absent. */
  readVerifiedReleasePackageIdentity(packageRoot: string): VerifiedReleaseIdentity;
  readVerifiedNativeClaudePackageIdentity(packageRoot: string): VerifiedNativeClaudeIdentity;
}

let provided: PackageIdentityPort | null = null;

export function providePackageIdentityPort(port: PackageIdentityPort): void {
  provided = port;
}

/** Throws when distribution is not loaded: an unverified package is never trusted. */
export function packageIdentityPort(): PackageIdentityPort {
  if (provided === null) {
    throw new Error("guild: the package-identity port is not provided (distribution is not loaded) — refusing to trust an unverified package");
  }
  return provided;
}

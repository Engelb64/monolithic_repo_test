import type { IContext } from "@core/common";

export interface SessionInfo {
  userId: string;
  tenantId: string;
  lastLoginTime: string;
  lastKnownIP?: string;
  sessionAge: number; // in minutes
}

export class SessionTrustManager {
  /**
   * Determine if we should trust an existing session more than IP geolocation data
   * This implements the requirement: "trust an already initiated session more than IP geolocation data"
   */
  static shouldTrustExistingSession(
    currentIP: string,
    sessionInfo: SessionInfo,
    ctx: IContext
  ): boolean {
    // If session is less than 12 hours old, trust it more than IP changes
    const sessionAgeHours = sessionInfo.sessionAge / 60;
    
    if (sessionAgeHours < 12) {
      ctx.logger.verbose("Trusting existing session over IP geolocation", {
        userId: sessionInfo.userId,
        sessionAgeHours,
        currentIP,
        lastKnownIP: sessionInfo.lastKnownIP
      });
      return true;
    }

    // If session is older than 12 hours, be more cautious
    ctx.logger.verbose("Session is old, being more cautious with IP changes", {
      userId: sessionInfo.userId,
      sessionAgeHours,
      currentIP,
      lastKnownIP: sessionInfo.lastKnownIP
    });
    return false;
  }

  /**
   * Calculate session age in minutes
   */
  static calculateSessionAge(lastLoginTime: string): number {
    const lastLogin = new Date(lastLoginTime);
    const now = new Date();
    const diffMs = now.getTime() - lastLogin.getTime();
    return Math.floor(diffMs / (1000 * 60)); // Convert to minutes
  }

  /**
   * Create session info from token payload
   */
  static createSessionInfo(payload: any): SessionInfo {
    const lastLoginTime = payload.iat ? new Date(payload.iat * 1000).toISOString() : new Date().toISOString();
    
    return {
      userId: payload.sub || payload.userId,
      tenantId: payload.tenantId,
      lastLoginTime,
      sessionAge: this.calculateSessionAge(lastLoginTime)
    };
  }
}


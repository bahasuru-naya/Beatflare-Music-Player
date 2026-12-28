export const AGREEMENT_VERSION = '1.1.0';
export const AGREEMENT_STORAGE_KEY = 'beatflare-content-agreement-v1';

export interface AgreementState {
  version: string;
  accepted: boolean;
  timestamp: string;
}

export const AGREEMENT_TITLE = 'Beatflare Music Player – Content Usage and Copyright Agreement';

export const AGREEMENT_INTRO =
  "By using Beatflare's internet music discovery, web page scanning, audio-import, downloading, and editing features, you acknowledge and agree to the following:";

export const AGREEMENT_CLAUSES: string[] = [
  '1. You are solely responsible for checking and verifying the legal, copyright, and licensing status of any audio source before previewing, downloading, importing, trimming, or editing any content.',
  '2. Beatflare displays all matching public web discovery sources and available license information without filtering; the presence of a search result or download link does not mean the content is copyright-free or permitted for your intended use.',
  '3. Copyrighted music and other protected content must not be downloaded, reproduced, distributed, modified, or used without the permission of the relevant copyright holder or another valid legal basis.',
  '4. Content must only be used within the scope of the applicable license, permission, or legal exception. Personal use does not automatically authorize downloading, editing, or copying copyrighted content.',
  '5. Before downloading or editing any discovered audio, you must review the source page and license terms and provide your explicit consent confirming you hold the necessary rights or legal authorization.',
  '6. You agree to comply with applicable copyright laws, intellectual property regulations, and the terms and conditions of third-party websites, archives, and platforms.',
  '7. Beatflare is an independent, open-source music player. It does not grant users any copyright licenses or ownership rights over third-party content and does not encourage copyright infringement or DRM circumvention.',
  '8. Beatflare and its contributors do not guarantee the availability, accuracy, safety, legality, or licensing status of external websites or third-party audio files.',
  '9. Nothing in this agreement excludes or limits liability where such exclusion or limitation is prohibited by applicable law.',
];

export const AGREEMENT_ACCEPTANCE_COPY =
  'By selecting "I Agree", you confirm that you have read and understood this agreement, accept full responsibility for verifying the legal status of external audio sources, and agree to obtain/verify proper rights before downloading or editing any track.';

export function readAgreementState(storage: Storage = localStorage): AgreementState | null {
  try {
    const raw = storage.getItem(AGREEMENT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AgreementState>;
    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      typeof parsed.version !== 'string' ||
      typeof parsed.accepted !== 'boolean' ||
      typeof parsed.timestamp !== 'string'
    ) {
      return null;
    }
    return {
      version: parsed.version,
      accepted: parsed.accepted,
      timestamp: parsed.timestamp,
    };
  } catch {
    return null;
  }
}

export function isAgreementAcceptedForCurrentVersion(storage: Storage = localStorage): boolean {
  const state = readAgreementState(storage);
  return Boolean(state && state.accepted === true && state.version === AGREEMENT_VERSION);
}

export function saveAgreementDecision(
  accepted: boolean,
  storage: Storage = localStorage
): AgreementState {
  const state: AgreementState = {
    version: AGREEMENT_VERSION,
    accepted,
    timestamp: new Date().toISOString(),
  };
  storage.setItem(AGREEMENT_STORAGE_KEY, JSON.stringify(state));
  return state;
}

export function clearAgreementDecision(storage: Storage = localStorage): void {
  storage.removeItem(AGREEMENT_STORAGE_KEY);
}

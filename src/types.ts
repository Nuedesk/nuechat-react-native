export interface NueChatSdkRef {
  register: (userData: { id: string; email: string }) => void;
  initialize: () => void;
}

export interface SDKConfig {
  url?: string;
  apiKey: string;
  platformKeys?: {
    ios?: string;
    android?: string;
  };
  user?: UserData;
}

export interface UserData {
  id: string;
  email: string;
  firstName?: string;
  lastName?: string;
}

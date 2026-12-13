export type CosmeticCategory='livery';
export type CosmeticDefinition={id:string;category:CosmeticCategory;displayName:string;description:string;aircraftRestriction:string;unlockType:'free'|'credits'|'included'|'tokens';creditPrice:number;skyTokenPrice:number;requiredLevel:number;visualConfig:{base:number;primary:number;accent:number};retired:boolean};
export declare const cosmeticCatalog:CosmeticDefinition[];
export declare const firehawkNeonVenomId:'firehawk-neon-venom';
export declare const bluejayRoyalSkyId:'bluejay-royal-sky';
export declare const defaultCosmeticIds:string[];
export declare const newPilotLiveryIds:Readonly<{trainer:'bluejay-classic'}>;
export declare const fallbackLiveryIds:Readonly<{trainer:string;cargo:undefined;privateJet:undefined;fighter:undefined}>;
export declare function cosmeticUnlockPrice(item:CosmeticDefinition,currency?:'CREDITS'|'SKY_TOKENS'):number|undefined;

import { collaborationStudies } from "./collaboration";
import { marketplaceStudies } from "./marketplaces";
import { platformStudies } from "./platforms";

export const caseStudies = [...marketplaceStudies, ...collaborationStudies, ...platformStudies];
export const featuredCaseStudies = [marketplaceStudies[0], marketplaceStudies[1], marketplaceStudies[2], collaborationStudies[0]];

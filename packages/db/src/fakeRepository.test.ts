import { FakeCampaignRepository } from './fakeRepository.ts';
import { runCampaignRepositoryContractTests } from './repositoryContractTests.ts';

runCampaignRepositoryContractTests('FakeCampaignRepository', () => new FakeCampaignRepository());

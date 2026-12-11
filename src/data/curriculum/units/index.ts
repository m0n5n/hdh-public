// 교육과정 단위 파일 목록. scripts/curriculum-csv.mts가 이 폴더의 JSON 파일로 다시 만든다(손으로 고쳐도 된다).
// (tests/data.test.ts가 이 폴더의 JSON 파일이 모두 목록에 있는지 확인한다.)
import deptConvergenceSecurity from './dept-convergence-security.json';
import deptCrecon2771 from './dept-crecon-2771.json';
import deptCrecon2779 from './dept-crecon-2779.json';
import deptCrecon2798 from './dept-crecon-2798.json';
import deptDesign5182 from './dept-design-5182.json';
import deptDesign5189 from './dept-design-5189.json';
import deptFutureplus733 from './dept-futureplus-733.json';
import deptFutureplus736 from './dept-futureplus-736.json';
import deptFutureplus739 from './dept-futureplus-739.json';
import deptFutureplus742 from './dept-futureplus-742.json';
import deptFutureplus745 from './dept-futureplus-745.json';
import deptFutureplus748 from './dept-futureplus-748.json';
import deptFutureplus751 from './dept-futureplus-751.json';
import deptFutureplus756 from './dept-futureplus-756.json';
import deptFutureplus766 from './dept-futureplus-766.json';
import deptGlobal1513 from './dept-global-1513.json';
import deptGlobal1528 from './dept-global-1528.json';
import deptHmnart5650 from './dept-hmnart-5650.json';
import deptHmnart5657 from './dept-hmnart-5657.json';
import deptHmnart5664 from './dept-hmnart-5664.json';
import deptHmnart5671 from './dept-hmnart-5671.json';
import deptHmnart5678 from './dept-hmnart-5678.json';
import mdAiCoreNvidia from './md-ai-core-nvidia.json';
import mdAiExpert from './md-ai-expert.json';
import mdAi from './md-ai.json';
import mdCloud from './md-cloud.json';
import mdCounseling from './md-counseling.json';
import mdDataProblemSolving from './md-data-problem-solving.json';
import mdDualEditor from './md-dual-editor.json';
import mdElectrical from './md-electrical.json';
import mdFranchise from './md-franchise.json';
import mdGlobalBrand from './md-global-brand.json';
import mdGlobalBusiness from './md-global-business.json';
import mdHancomDataViz from './md-hancom-data-viz.json';
import mdHancomDigitalWork from './md-hancom-digital-work.json';
import mdMarketing from './md-marketing.json';
import mdMedicalData from './md-medical-data.json';
import mdMobility from './md-mobility.json';
import mdOnDeviceAi from './md-on-device-ai.json';
import mdPhotoVideo from './md-photo-video.json';
import mdPhysicalAi from './md-physical-ai.json';
import mdPrivacy from './md-privacy.json';
import mdSapAbap from './md-sap-abap.json';
import mdSapBusiness from './md-sap-business.json';
import mdScienceTech from './md-science-tech.json';
import mdStartupApplied from './md-startup-applied.json';
import mdStartupPre from './md-startup-pre.json';
import mdTrustworthyAi from './md-trustworthy-ai.json';
import mdVfx from './md-vfx.json';
import mdWebtoon from './md-webtoon.json';
import mdXr from './md-xr.json';
import trackBigdata from './track-bigdata.json';
import trackBizEcon from './track-biz-econ.json';
import trackDesign5105 from './track-design-5105.json';
import trackDesign5112 from './track-design-5112.json';
import trackDesign5119 from './track-design-5119.json';
import trackDesign5126 from './track-design-5126.json';
import trackDesign5133 from './track-design-5133.json';
import trackDesign5140 from './track-design-5140.json';
import trackDesign5147 from './track-design-5147.json';
import trackDesign5154 from './track-design-5154.json';
import trackDesign5161 from './track-design-5161.json';
import trackDesign5168 from './track-design-5168.json';
import trackDesign5175 from './track-design-5175.json';
import trackEconFin from './track-econ-fin.json';
import trackEngineering4889 from './track-engineering-4889.json';
import trackEngineering4903 from './track-engineering-4903.json';
import trackEngineering4910 from './track-engineering-4910.json';
import trackEngineering4917 from './track-engineering-4917.json';
import trackEngineering4924 from './track-engineering-4924.json';
import trackEngineering4931 from './track-engineering-4931.json';
import trackEngineering4938 from './track-engineering-4938.json';
import trackEngineering4945 from './track-engineering-4945.json';
import trackEngineering4966 from './track-engineering-4966.json';
import trackEngineering4973 from './track-engineering-4973.json';
import trackEngineering4980 from './track-engineering-4980.json';
import trackEngineering4987 from './track-engineering-4987.json';
import trackEngineering4994 from './track-engineering-4994.json';
import trackEngineering5022 from './track-engineering-5022.json';
import trackHmnart5572 from './track-hmnart-5572.json';
import trackHmnart5579 from './track-hmnart-5579.json';
import trackHmnart5586 from './track-hmnart-5586.json';
import trackHmnart5593 from './track-hmnart-5593.json';
import trackHmnart5601 from './track-hmnart-5601.json';
import trackHmnart5608 from './track-hmnart-5608.json';
import trackHmnart5615 from './track-hmnart-5615.json';
import trackHmnart5622 from './track-hmnart-5622.json';
import trackHmnart5629 from './track-hmnart-5629.json';
import trackHmnart5636 from './track-hmnart-5636.json';
import trackHmnart5643 from './track-hmnart-5643.json';
import trackSclscn5262 from './track-sclscn-5262.json';
import trackSclscn5269 from './track-sclscn-5269.json';
import trackSclscn5290 from './track-sclscn-5290.json';
import trackSclscn5297 from './track-sclscn-5297.json';
import trackSclscn5305 from './track-sclscn-5305.json';
import trackSclscn5315 from './track-sclscn-5315.json';
import trackSclscn5323 from './track-sclscn-5323.json';
import trackSclscn5330 from './track-sclscn-5330.json';
import trackSclscn5338 from './track-sclscn-5338.json';
import trackSclscn5346 from './track-sclscn-5346.json';

export const unitFiles: Record<string, unknown> = {
  'dept-convergence-security.json': deptConvergenceSecurity,
  'dept-crecon-2771.json': deptCrecon2771,
  'dept-crecon-2779.json': deptCrecon2779,
  'dept-crecon-2798.json': deptCrecon2798,
  'dept-design-5182.json': deptDesign5182,
  'dept-design-5189.json': deptDesign5189,
  'dept-futureplus-733.json': deptFutureplus733,
  'dept-futureplus-736.json': deptFutureplus736,
  'dept-futureplus-739.json': deptFutureplus739,
  'dept-futureplus-742.json': deptFutureplus742,
  'dept-futureplus-745.json': deptFutureplus745,
  'dept-futureplus-748.json': deptFutureplus748,
  'dept-futureplus-751.json': deptFutureplus751,
  'dept-futureplus-756.json': deptFutureplus756,
  'dept-futureplus-766.json': deptFutureplus766,
  'dept-global-1513.json': deptGlobal1513,
  'dept-global-1528.json': deptGlobal1528,
  'dept-hmnart-5650.json': deptHmnart5650,
  'dept-hmnart-5657.json': deptHmnart5657,
  'dept-hmnart-5664.json': deptHmnart5664,
  'dept-hmnart-5671.json': deptHmnart5671,
  'dept-hmnart-5678.json': deptHmnart5678,
  'md-ai-core-nvidia.json': mdAiCoreNvidia,
  'md-ai-expert.json': mdAiExpert,
  'md-ai.json': mdAi,
  'md-cloud.json': mdCloud,
  'md-counseling.json': mdCounseling,
  'md-data-problem-solving.json': mdDataProblemSolving,
  'md-dual-editor.json': mdDualEditor,
  'md-electrical.json': mdElectrical,
  'md-franchise.json': mdFranchise,
  'md-global-brand.json': mdGlobalBrand,
  'md-global-business.json': mdGlobalBusiness,
  'md-hancom-data-viz.json': mdHancomDataViz,
  'md-hancom-digital-work.json': mdHancomDigitalWork,
  'md-marketing.json': mdMarketing,
  'md-medical-data.json': mdMedicalData,
  'md-mobility.json': mdMobility,
  'md-on-device-ai.json': mdOnDeviceAi,
  'md-photo-video.json': mdPhotoVideo,
  'md-physical-ai.json': mdPhysicalAi,
  'md-privacy.json': mdPrivacy,
  'md-sap-abap.json': mdSapAbap,
  'md-sap-business.json': mdSapBusiness,
  'md-science-tech.json': mdScienceTech,
  'md-startup-applied.json': mdStartupApplied,
  'md-startup-pre.json': mdStartupPre,
  'md-trustworthy-ai.json': mdTrustworthyAi,
  'md-vfx.json': mdVfx,
  'md-webtoon.json': mdWebtoon,
  'md-xr.json': mdXr,
  'track-bigdata.json': trackBigdata,
  'track-biz-econ.json': trackBizEcon,
  'track-design-5105.json': trackDesign5105,
  'track-design-5112.json': trackDesign5112,
  'track-design-5119.json': trackDesign5119,
  'track-design-5126.json': trackDesign5126,
  'track-design-5133.json': trackDesign5133,
  'track-design-5140.json': trackDesign5140,
  'track-design-5147.json': trackDesign5147,
  'track-design-5154.json': trackDesign5154,
  'track-design-5161.json': trackDesign5161,
  'track-design-5168.json': trackDesign5168,
  'track-design-5175.json': trackDesign5175,
  'track-econ-fin.json': trackEconFin,
  'track-engineering-4889.json': trackEngineering4889,
  'track-engineering-4903.json': trackEngineering4903,
  'track-engineering-4910.json': trackEngineering4910,
  'track-engineering-4917.json': trackEngineering4917,
  'track-engineering-4924.json': trackEngineering4924,
  'track-engineering-4931.json': trackEngineering4931,
  'track-engineering-4938.json': trackEngineering4938,
  'track-engineering-4945.json': trackEngineering4945,
  'track-engineering-4966.json': trackEngineering4966,
  'track-engineering-4973.json': trackEngineering4973,
  'track-engineering-4980.json': trackEngineering4980,
  'track-engineering-4987.json': trackEngineering4987,
  'track-engineering-4994.json': trackEngineering4994,
  'track-engineering-5022.json': trackEngineering5022,
  'track-hmnart-5572.json': trackHmnart5572,
  'track-hmnart-5579.json': trackHmnart5579,
  'track-hmnart-5586.json': trackHmnart5586,
  'track-hmnart-5593.json': trackHmnart5593,
  'track-hmnart-5601.json': trackHmnart5601,
  'track-hmnart-5608.json': trackHmnart5608,
  'track-hmnart-5615.json': trackHmnart5615,
  'track-hmnart-5622.json': trackHmnart5622,
  'track-hmnart-5629.json': trackHmnart5629,
  'track-hmnart-5636.json': trackHmnart5636,
  'track-hmnart-5643.json': trackHmnart5643,
  'track-sclscn-5262.json': trackSclscn5262,
  'track-sclscn-5269.json': trackSclscn5269,
  'track-sclscn-5290.json': trackSclscn5290,
  'track-sclscn-5297.json': trackSclscn5297,
  'track-sclscn-5305.json': trackSclscn5305,
  'track-sclscn-5315.json': trackSclscn5315,
  'track-sclscn-5323.json': trackSclscn5323,
  'track-sclscn-5330.json': trackSclscn5330,
  'track-sclscn-5338.json': trackSclscn5338,
  'track-sclscn-5346.json': trackSclscn5346,
};

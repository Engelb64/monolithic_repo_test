import { useFlag } from "@core/feature-flags/clients";
import { Card } from "@core/ui-legacy";

import DynamicFormContext from "../../common/DynamicFormContext";
import DynamicForm from "../../components/DynamicForm";
import type { DetailsPageProps } from "./types";
import { ActionButtonsWrapper, DynamicFormWrapper, SectionStyled } from "./UserInfoPage-styled";

const Page = ({
  archived,
  isLoading,
  entityLoading,
  renderActionButtons,
  fieldsData,
  dynamicFormContext,
  showCardSection,
  renderCards,
  user,
}: DetailsPageProps) => {
  const areEntitlementsEnabled = useFlag("release-entitlements");

  return (
    <>
      <SectionStyled {...{ isDeactivated: archived }}>
        <Card {...{ loading: isLoading || entityLoading }}>
          <ActionButtonsWrapper>
            {renderActionButtons && renderActionButtons()}
          </ActionButtonsWrapper>
          {fieldsData && (
            <DynamicFormContext.Provider {...{ value: dynamicFormContext }}>
              <DynamicFormWrapper
                {...{
                  isVirtualMultiCardEnabled: false,
                  areEntitlementsEnabled,
                  archived: user.archived,
                }}
              >
                <DynamicForm
                  {...{
                    fields: fieldsData?.userForm?.fields,
                    entity: fieldsData?.userForm?.user,
                    actions: () => {
                      /**/
                    },
                    onSubmit: () => {
                      /**/
                    },
                  }}
                />
              </DynamicFormWrapper>
            </DynamicFormContext.Provider>
          )}
          {archived && <p>This user is currently deactivated.</p>}
        </Card>
      </SectionStyled>
      {showCardSection && renderCards && renderCards()}
    </>
  );
};

export default Page;

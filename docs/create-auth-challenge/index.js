const axios = require('axios');
const uuid = require('uuid');

// TODO set these from env variables
const API_URL = "https://api.centercard.com"; // stage uses https://stage2-api.centercard.com
const RTE_FE_URL = "https://my.app-center.com"; // stage uses https://core-stage.center.sh
const WEBHOOK_URL = "https://hooks.slack.com/triggers/<SOME-SLACK-TRIGGER>";

exports.handler = async event => {
  if (event.request.userAttributes["custom:ismagiclink"] === "true") {
    let secretLoginCode;
    if (!event.request.session || !event.request.session.length) {

        // This is a new auth session
        // Generate a new secret login code and mail it to the user
        secretLoginCode = generateRandomString(6);
        
        const emailPattern = /^otp\+[a-f0-9]{8}-([a-f0-9]{4}-){3}[a-f0-9]{12}@getcenter\.com$/;
        const testEmail = "<test-email-for-slack-flow>";
        
        // Check if the email matches the specified pattern
        if (emailPattern.test(event.request.userAttributes.email) || event.request.userAttributes.email === testEmail) {    // If email matches the pattern, post to webhook with JSON string version of userAttributes
            await sendSlack(event.request.userAttributes.email, secretLoginCode, event.request.userAttributes["custom:orgid"], event.request.userAttributes["custom:userid"]);            
            
        } else {
            await sendEmail(event.request.userAttributes.email, secretLoginCode, event.request.userAttributes.name);
        }        
    } else {

        // There's an existing session. Don't generate new digits but
        // re-use the code from the current session. This allows the user to
        // make a mistake when keying in the code and to then retry, rather
        // the needing to e-mail the user an all new code again.    
        const previousChallenge = event.request.session.slice(-1)[0];
        secretLoginCode = previousChallenge.challengeMetadata.match(/CODE-(.*)/)[1];
    }

    // This is sent back to the client app
    event.response.publicChallengeParameters = {
        email: event.request.userAttributes.email
    };

    // Add the secret login code to the private challenge parameters
    // so it can be verified by the "Verify Auth Challenge Response" trigger
    event.response.privateChallengeParameters = { secretLoginCode };

    // Add the secret login code to the session so it is available
    // in a next invocation of the "Create Auth Challenge" trigger
    event.response.challengeMetadata = `CODE-${secretLoginCode}`;

    return event;
  } else {
      const secretLoginCode = uuid.v4();

      await axios.post(`${process.env.OAUTH_SERVICE_URL}/saml/sso/authchallenge`, {
        email: event.request.userAttributes.email,
        secretLoginCode,
      });
      
      event.response.publicChallengeParameters = { email: event.request.userAttributes.email };
    
      event.response.privateChallengeParameters = { secretLoginCode };
    
      event.response.challengeMetadata = `CODE-CHALLENGE`;
    
      return event;  
  }
  
};

function generateRandomString(length) {
    const characters = 'ABCDEFGHIJKLMNPQRTUVWXYZ12346789';
    let result = '';
    const charactersLength = characters.length;
    for (let i = 0; i < length; i++) {
        result += characters.charAt(Math.floor(Math.random() * charactersLength)).toUpperCase();
    }
    return result;
}

async function sendEmail(emailAddress, secretLoginCode, name) {
    const nameParts = name.split(',');
    
    // replace with stable url
    return await axios.post(`${API_URL}/emails/v3.0/magic-link-email`, {
        user: {
            email: emailAddress,
            name: nameParts.length === 2 ? nameParts[1].trim() : nameParts[0].trim()
        },
        code: secretLoginCode,
        loginLink: `${RTE_FE_URL}/login`
      });
}

async function sendSlack(emailAddress, secretLoginCode, orgId, userId) {
    let orgName = '';
    try {
        const res = await axios.get(`${API_URL}/organizations/v3.0/basicinfo/${orgId}`, {
              headers: { Origin: RTE_FE_URL },
        });
        orgName = res.data.name;
    } catch (e) {
        orgName = `Failed to Fetch with error: ${e}`;
    } finally {
        return axios.post(WEBHOOK_URL, {
            email: emailAddress,
            loginCode: secretLoginCode,
            orgId,
            userId,
            orgName,
        });
    }
}
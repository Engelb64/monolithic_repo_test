const { Lambda } = require('aws-sdk');

class Invoker {
    lambdaFunctionName = '';
    env = 'dev';
    serviceAccount = {
        orgID: '*',
        loginID: 'expense-validation-script@invoker',
        firstName: 'expense',
        lastName: 'validation',
        emailAddress: 'expense-validation-script@invoker',
        ID: 'expense-validation-script',
        cards: [],
        roles: ['CR'],
    };

    constructor(service, alias = 'stable', env = 'dev') {
        this.env = env;
        this.lambdaFunctionName = `${service}-v3-0-${this.env}${alias ? `:${alias}`: ''}`;
    }

    setUser(user) {
        this.serviceAccount = { ...this.serviceAccount, ...user };
    }

    async send(method, resourcePath, params = {}) {
        const { path, query, body, headers } = params;
        return new Promise((resolve, reject) => {
            const event = {
                httpMethod: method,
                resourcePath: resourcePath,
                pathParams: path || {},
                queryParams: query || {},
                requestBody: body || {},
                headers: headers || {},
                protectFields: false,
                context: {
                    principalID: 'expense-validation-script',
                    requestID: `expense-validation:${method}:${Date.now()}`,
                    user: Buffer.from(JSON.stringify(this.serviceAccount)),
                },
            };

            const invokeParams = {
                FunctionName: this.lambdaFunctionName,
                Payload: Buffer.from(JSON.stringify(event)),
            };

            const serviceLambda = new Lambda({ region: 'us-west-2' });
            serviceLambda.invoke(invokeParams, (err, data) => {
                if (err) return reject(err);

                try {
                    let payload;
                    if (Buffer.isBuffer(data.Payload)) {
                        payload = data.Payload.toString('utf-8');
                    } else {
                        payload = data.Payload;
                    }

                    let response = JSON.parse(payload);

                    if (data.FunctionError) {
                        const err = response.errorMessage || response;
                        return reject(new Error(err));
                    } else {
                        try {
                            response = JSON.parse(response.body);
                        } catch (err) {}

                        return resolve(response);
                    }
                } catch (err) {
                    return reject(err);
                }
            });
        });
    }
}

module.exports = Invoker;

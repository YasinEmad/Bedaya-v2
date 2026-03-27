import { z } from 'zod';
import { adultPatientApiSchema } from './schemas/adultPatient.js';
import { loginSchema, bootstrapSchema } from './schemas/auth.js';
function toOA(schema) {
    return z.toJSONSchema(schema, { target: 'openapi-3.0', unrepresentable: 'any' });
}
const errorResponse = {
    description: 'Error',
    content: {
        'application/json': {
            schema: {
                type: 'object',
                properties: {
                    success: { type: 'boolean', example: false },
                    message: { type: 'string' },
                },
            },
        },
    },
};
function jsonBody(schema) {
    return { required: true, content: { 'application/json': { schema } } };
}
export function buildOpenApiDocument() {
    return {
        openapi: '3.0.3',
        info: { title: 'Bedaya API', version: '1.0.0', description: 'Medical convoy dashboard API' },
        servers: [{ url: '/api/v1' }],
        paths: {
            '/auth/setup-required': {
                get: {
                    tags: ['Auth'],
                    summary: 'Check if bootstrap is needed',
                    responses: { '200': { description: 'OK' } },
                },
            },
            '/auth/bootstrap': {
                post: {
                    tags: ['Auth'],
                    summary: 'Create first admin user',
                    requestBody: jsonBody(toOA(bootstrapSchema)),
                    responses: { '201': { description: 'Created' }, '400': errorResponse, '403': errorResponse },
                },
            },
            '/auth/login': {
                post: {
                    tags: ['Auth'],
                    summary: 'Login',
                    requestBody: jsonBody(toOA(loginSchema)),
                    responses: { '200': { description: 'OK' }, '400': errorResponse, '401': errorResponse },
                },
            },
            '/auth/refresh': {
                post: {
                    tags: ['Auth'],
                    summary: 'Refresh access token via httpOnly cookie',
                    responses: { '200': { description: 'OK' }, '401': errorResponse },
                },
            },
            '/auth/me': {
                get: {
                    tags: ['Auth'],
                    summary: 'Get current user',
                    security: [{ bearer: [] }],
                    responses: { '200': { description: 'OK' }, '401': errorResponse },
                },
            },
            '/patients/adults': {
                get: {
                    tags: ['Patients'],
                    summary: 'List adult patients (paginated)',
                    security: [{ bearer: [] }],
                    parameters: [
                        { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
                        { name: 'limit', in: 'query', schema: { type: 'integer', default: 20 } },
                        { name: 'search', in: 'query', schema: { type: 'string' } },
                    ],
                    responses: { '200': { description: 'OK' } },
                },
                post: {
                    tags: ['Patients'],
                    summary: 'Create adult patient',
                    security: [{ bearer: [] }],
                    requestBody: jsonBody(toOA(adultPatientApiSchema)),
                    responses: { '201': { description: 'Created' }, '400': errorResponse, '409': errorResponse },
                },
            },
            '/patients/adults/{patientId}': {
                get: {
                    tags: ['Patients'],
                    summary: 'Get adult patient by code or ID',
                    security: [{ bearer: [] }],
                    parameters: [{ name: 'patientId', in: 'path', required: true, schema: { type: 'string' } }],
                    responses: { '200': { description: 'OK' }, '404': errorResponse },
                },
                put: {
                    tags: ['Patients'],
                    summary: 'Update adult patient',
                    security: [{ bearer: [] }],
                    parameters: [{ name: 'patientId', in: 'path', required: true, schema: { type: 'string' } }],
                    requestBody: jsonBody(toOA(adultPatientApiSchema)),
                    responses: { '200': { description: 'OK' }, '400': errorResponse, '404': errorResponse },
                },
                delete: {
                    tags: ['Patients'],
                    summary: 'Delete adult patient',
                    security: [{ bearer: [] }],
                    parameters: [{ name: 'patientId', in: 'path', required: true, schema: { type: 'string' } }],
                    responses: { '200': { description: 'OK' }, '404': errorResponse },
                },
            },
        },
        components: {
            securitySchemes: {
                bearer: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
            },
        },
    };
}

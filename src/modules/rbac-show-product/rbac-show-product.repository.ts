import { Injectable } from "@nestjs/common";
import { DatabaseService } from "../../database/database.service.js";


@Injectable()
export class RbacRepo {
    constructor(private readonly db:DatabaseService){};

    async getProduct(){
        //do database task
        return {
            message:"Product Read"
        }
    }
}
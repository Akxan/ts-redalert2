import * as THREE from 'three';
export class BufferGeometryUtils {
    static mergeVertices(geometry: THREE.BufferGeometry, tolerance: number = 1e-4): THREE.BufferGeometry {
        tolerance = Math.max(tolerance, Number.EPSILON);
        const indices = geometry.getIndex();
        const positionAttribute = geometry.getAttribute("position");
        const indexCount = (indices || positionAttribute).count;
        const getters = [
            (attr: THREE.BufferAttribute, index: number) => attr.getX(index),
            (attr: THREE.BufferAttribute, index: number) => attr.getY(index),
            (attr: THREE.BufferAttribute, index: number) => attr.getZ(index),
            (attr: THREE.BufferAttribute, index: number) => attr.getW(index),
        ];
        const attributes = Object.keys(geometry.attributes).map((name) => geometry.getAttribute(name) as THREE.BufferAttribute);
        const hashPrecision = Math.max(10000, Math.pow(10, Math.log10(1 / tolerance)));
        const size = attributes.reduce((sum, { itemSize }) => sum + itemSize, 0);
        // Rounded numbers of every vertex that is kept, and a hash table with their places in it.
        let rows = new Int32Array(1024 * size);
        let table = new Int32Array(4096).fill(-1);
        /** Which vertex of the geometry every kept one was. */
        const kept: number[] = [];
        /** New number of the vertices that were looked at. */
        const known = new Int32Array(positionAttribute.count).fill(-1);
        const row = new Int32Array(size);
        const isRow = (vertex: number) => {
            for (let i = 0, at = vertex * size; i < size; i++, at++) {
                if (rows[at] !== row[i]) {
                    return false;
                }
            }
            return true;
        };
        const hashOf = (values: Int32Array, from: number) => {
            let hash = 0;
            for (let i = 0; i < size; i++) {
                hash = Math.imul(hash ^ values[from + i], 0x9e3779b1);
                hash ^= hash >>> 15;
            }
            return hash;
        };
        const newIndices = new Uint32Array(indexCount);
        for (let i = 0; i < indexCount; i++) {
            const index = indices ? indices.getX(i) : i;
            if (known[index] < 0) {
                let at = 0;
                for (const attribute of attributes) {
                    for (let j = 0; j < attribute.itemSize; j++) {
                        row[at++] = ~~(getters[j](attribute, index) * hashPrecision);
                    }
                }
                let slot = hashOf(row, 0) & table.length - 1;
                while (table[slot] >= 0 && !isRow(table[slot])) {
                    slot = slot + 1 & table.length - 1;
                }
                if (table[slot] < 0) {
                    const vertex = table[slot] = kept.length;
                    kept.push(index);
                    if (rows.length < kept.length * size) {
                        const larger = new Int32Array(rows.length * 2);
                        larger.set(rows);
                        rows = larger;
                    }
                    rows.set(row, vertex * size);
                    known[index] = vertex;
                    if (kept.length * 2 > table.length) {
                        table = new Int32Array(table.length * 4).fill(-1);
                        for (let other = 0; other < kept.length; other++) {
                            let free = hashOf(rows, other * size) & table.length - 1;
                            while (table[free] >= 0) {
                                free = free + 1 & table.length - 1;
                            }
                            table[free] = other;
                        }
                    }
                }
                else {
                    known[index] = table[slot];
                }
            }
            newIndices[i] = known[index];
        }
        const take = (attribute: THREE.BufferAttribute) => {
            const { itemSize } = attribute, array = new (attribute.array.constructor as any)(kept.length * itemSize);
            for (let vertex = 0, at = 0; vertex < kept.length; vertex++) {
                for (let j = 0; j < itemSize; j++) {
                    array[at++] = getters[j](attribute, kept[vertex]);
                }
            }
            return new THREE.BufferAttribute(array, itemSize, attribute.normalized);
        };
        const result = geometry.clone();
        for (const name of Object.keys(geometry.attributes)) {
            result.setAttribute(name, take(geometry.getAttribute(name) as THREE.BufferAttribute));
            const morphAttributes = geometry.morphAttributes[name];
            if (morphAttributes) {
                result.morphAttributes[name] = morphAttributes.map((attribute) => take(attribute as THREE.BufferAttribute));
            }
        }
        result.setIndex(new THREE.BufferAttribute(newIndices, 1));
        return result;
    }
    static mergeBufferGeometries(geometries: THREE.BufferGeometry[], useGroups: boolean = false): THREE.BufferGeometry {
        const isIndexed = geometries[0].index !== null;
        const attributesUsed = new Set(Object.keys(geometries[0].attributes));
        const mergedAttributes: {
            [key: string]: THREE.BufferAttribute[];
        } = {};
        const mergedGeometry = new THREE.BufferGeometry();
        let offset = 0;
        for (let i = 0; i < geometries.length; ++i) {
            const geometry = geometries[i];
            let attributeCount = 0;
            if (isIndexed !== (geometry.index !== null)) {
                throw new Error("mergeBufferGeometries() failed with geometry at index " + i +
                    ". All geometries must have compatible attributes; make sure index attribute exists among all geometries, or in none of them.");
            }
            if (Object.keys(geometry.morphAttributes).length) {
                throw new Error("mergeBufferGeometries() failed with geometry at index " + i +
                    ". Morph attributes are not supported");
            }
            for (const name in geometry.attributes) {
                if (!attributesUsed.has(name)) {
                    throw new Error("mergeBufferGeometries() failed with geometry at index " + i +
                        '. All geometries must have compatible attributes; make sure "' + name +
                        '" attribute exists among all geometries, or in none of them.');
                }
                if (mergedAttributes[name] === undefined) {
                    mergedAttributes[name] = [];
                }
                mergedAttributes[name].push(geometry.attributes[name] as THREE.BufferAttribute);
                attributeCount++;
            }
            if (attributeCount !== attributesUsed.size) {
                throw new Error("mergeBufferGeometries() failed with geometry at index " + i +
                    ". Make sure all geometries have the same number of attributes.");
            }
            if (useGroups) {
                let count: number;
                if (isIndexed) {
                    count = geometry.index!.count;
                }
                else {
                    if (geometry.attributes.position === undefined) {
                        throw new Error("mergeBufferGeometries() failed with geometry at index " + i +
                            ". The geometry must have either an index or a position attribute");
                    }
                    count = geometry.attributes.position.count;
                }
                mergedGeometry.addGroup(offset, count, i);
                offset += count;
            }
        }
        if (isIndexed) {
            let indexOffset = 0;
            const mergedIndex: number[] = [];
            for (let i = 0; i < geometries.length; ++i) {
                const index = geometries[i].index!;
                for (let j = 0; j < index.count; ++j) {
                    mergedIndex.push(index.getX(j) + indexOffset);
                }
                indexOffset += geometries[i].attributes.position.count;
            }
            mergedGeometry.setIndex(new THREE.BufferAttribute(new (mergedIndex.length > 65535 ? Uint32Array : Uint16Array)(mergedIndex), 1));
        }
        for (const name in mergedAttributes) {
            const mergedAttribute = this.mergeBufferAttributes(mergedAttributes[name]);
            if (!mergedAttribute) {
                throw new Error("mergeBufferGeometries() failed while trying to merge the " + name + " attribute.");
            }
            mergedGeometry.setAttribute(name, mergedAttribute);
        }
        return mergedGeometry;
    }
    static mergeBufferAttributes(attributes: THREE.BufferAttribute[]): THREE.BufferAttribute | null {
        let arrayType: any;
        let itemSize: number;
        let normalized: boolean;
        let arrayLength = 0;
        for (let i = 0; i < attributes.length; ++i) {
            const attribute = attributes[i];
            if ((attribute as any).isInterleavedBufferAttribute) {
                throw new Error("mergeBufferAttributes() failed. InterleavedBufferAttributes are not supported.");
            }
            if (arrayType === undefined) {
                arrayType = attribute.array.constructor;
            }
            if (arrayType !== attribute.array.constructor) {
                throw new Error("mergeBufferAttributes() failed. BufferAttribute.array must be of consistent array types across matching attributes.");
            }
            if (itemSize === undefined) {
                itemSize = attribute.itemSize;
            }
            if (itemSize !== attribute.itemSize) {
                throw new Error("mergeBufferAttributes() failed. BufferAttribute.itemSize must be consistent across matching attributes.");
            }
            if (normalized === undefined) {
                normalized = attribute.normalized;
            }
            if (normalized !== attribute.normalized) {
                throw new Error("mergeBufferAttributes() failed. BufferAttribute.normalized must be consistent across matching attributes.");
            }
            arrayLength += attribute.array.length;
        }
        const mergedArray = new arrayType(arrayLength);
        let offset = 0;
        for (let i = 0; i < attributes.length; ++i) {
            mergedArray.set(attributes[i].array, offset);
            offset += attributes[i].array.length;
        }
        return new THREE.BufferAttribute(mergedArray, itemSize!, normalized!);
    }
}
